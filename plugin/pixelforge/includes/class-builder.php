<?php
/**
 * PixelForge Builder.
 *
 * Turns one stored Blueprint page (pages[0]) into a draft WordPress page
 * whose _elementor_data is built ONLY from native Elementor containers and
 * an allowlist of native widgets. The HTML widget is forbidden and can
 * never be emitted. All blueprint text is treated as untrusted and is
 * sanitized before it lands in a widget setting.
 *
 * @package PixelForge
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class PixelForge_Builder {

	/**
	 * Phase 0 widget allowlist: component type => Elementor widgetType.
	 * A component can only become a widget if its type is listed here AND
	 * the widgetType is actually registered on the target install.
	 */
	const WIDGET_MAP = array(
		'heading' => 'heading',
		'text'    => 'text-editor',
		'image'   => 'image',
		'button'  => 'button',
		'link'    => 'button',
		'video'   => 'video',
		'list'    => 'icon-list',
		'divider' => 'divider',
		'spacer'  => 'spacer',
		'form'    => 'form', // Elementor Pro only; checked at build time.
	);

	/** Elementor Pro form field types accepted from a blueprint. */
	const FORM_FIELD_TYPES = array( 'text', 'email', 'tel', 'number', 'url', 'textarea', 'date', 'select', 'radio', 'checkbox', 'password', 'hidden' );

	/** @var int Counter for generated element IDs. */
	private $id_counter = 0;

	/** @var array Build log being assembled. */
	private $log = array();

	/** @var string[] Preflight warnings to record in the build log. */
	private $preflight_warnings = array();

	/**
	 * Record preflight warnings (from pixelforge_preflight()) in the build
	 * log. Used by the REST build handler: when Atomic detection is
	 * 'unknown' the build proceeds, but the uncertainty must be visible in
	 * the log instead of being silently ignored.
	 *
	 * @param string[] $warnings Preflight warning strings.
	 */
	public function set_preflight_warnings( array $warnings ) {
		$this->preflight_warnings = array_values( array_filter( array_map( 'strval', $warnings ) ) );
	}

	/**
	 * Generate a short Elementor-style element ID.
	 *
	 * @return string
	 */
	private function gen_id() {
		$this->id_counter++;
		try {
			$raw = bin2hex( random_bytes( 4 ) );
		} catch ( Exception $e ) {
			$raw = md5( uniqid( '', true ) . $this->id_counter );
		}
		return substr( $raw, 0, 7 );
	}

	/**
	 * Registered Elementor widget types on this install (dynamic, never
	 * hardcoded beyond the Phase 0 allowlist).
	 *
	 * @return string[] List of widgetType names, empty if Elementor is off.
	 */
	public function registered_widget_types() {
		$types = array();
		if ( ! pixelforge_elementor_active() || ! isset( \Elementor\Plugin::$instance->widgets_manager ) ) {
			return $types;
		}
		try {
			$widgets = \Elementor\Plugin::$instance->widgets_manager->get_widget_types();
			if ( is_array( $widgets ) ) {
				foreach ( $widgets as $name => $widget ) {
					$types[] = is_string( $name ) ? $name : $widget->get_name();
				}
			}
		} catch ( Throwable $e ) {
			return array();
		}
		return $types;
	}

	/**
	 * Record a skipped component in the build log.
	 *
	 * @param string $component Component type from the blueprint.
	 * @param string $code      Failure code (spec Section 15).
	 * @param string $reason    Human readable reason.
	 */
	private function log_skip( $component, $code, $reason ) {
		$this->log['skipped'][] = array(
			'component' => $component,
			'code'      => $code,
			'reason'    => $reason,
		);
	}

	/**
	 * Sanitize a Custom CSS hint from the blueprint.
	 *
	 * Only CSS that is scoped through the Elementor "selector" token is
	 * accepted. Anything that could break out of a style context or smuggle
	 * markup/script is stripped; oversized hints are dropped.
	 *
	 * @param mixed $css Raw hint value.
	 * @return string Sanitized CSS, or '' when not usable.
	 */
	private function sanitize_custom_css( $css ) {
		if ( ! is_string( $css ) || '' === trim( $css ) ) {
			return '';
		}
		if ( strlen( $css ) > 4000 ) {
			return '';
		}
		if ( false === strpos( $css, 'selector' ) ) {
			return '';
		}
		$css = wp_strip_all_tags( $css );
		$css = str_replace( array( '<', '>', 'expression(', 'javascript:', 'vbscript:', '-moz-binding', 'behavior:' ), '', $css );
		return trim( $css );
	}

	/**
	 * Apply a component's optional custom_css hint to a settings array.
	 *
	 * @param array $component Blueprint component.
	 * @param array $settings  Elementor settings being built (by reference).
	 */
	private function apply_custom_css_hint( array $component, array &$settings ) {
		if ( ! empty( $component['custom_css'] ) ) {
			$css = $this->sanitize_custom_css( $component['custom_css'] );
			if ( '' !== $css ) {
				$settings['custom_css'] = $css;
			} else {
				$this->log_skip( isset( $component['type'] ) ? (string) $component['type'] : 'unknown', 'UNSUPPORTED_COMPONENT', 'custom_css hint was rejected by CSS validation and was not applied.' );
			}
		}
	}

	/**
	 * Build one widget node from a blueprint component.
	 *
	 * @param array    $component           Blueprint component record.
	 * @param string[] $registered_widgets  Registered widgetTypes on target.
	 * @return array|null Elementor widget node, or null when skipped.
	 */
	private function build_widget( array $component, array $registered_widgets ) {
		$type = isset( $component['type'] ) ? sanitize_key( (string) $component['type'] ) : '';

		// The HTML widget is permanently prohibited (spec Sections 1, 20).
		if ( 'html' === $type || ( isset( $component['widgetType'] ) && 'html' === $component['widgetType'] ) ) {
			$this->log_skip( 'html', 'UNSUPPORTED_COMPONENT', 'The HTML widget is prohibited in PixelForge. The component was not built.' );
			return null;
		}

		if ( ! isset( self::WIDGET_MAP[ $type ] ) ) {
			$this->log_skip( '' !== $type ? $type : 'unknown', 'UNSUPPORTED_COMPONENT', 'Component type is not in the Phase 0 allowlist and was skipped.' );
			return null;
		}

		$widget_type = self::WIDGET_MAP[ $type ];

		if ( 'form' === $type && ! pixelforge_elementor_pro_active() ) {
			$this->log_skip( 'form', 'WIDGET_UNAVAILABLE', 'Form component skipped because Elementor Pro is not active on this site.' );
			$this->log['recommendations'][] = 'Activate Elementor Pro so forms can be rebuilt with the native Pro Form widget.';
			return null;
		}

		if ( ! in_array( $widget_type, $registered_widgets, true ) ) {
			$this->log_skip( $type, 'WIDGET_UNAVAILABLE', sprintf( 'Widget "%s" is not registered on this Elementor install and was skipped.', $widget_type ) );
			return null;
		}

		$settings = array();

		switch ( $type ) {
			case 'heading':
				$text  = isset( $component['text'] ) ? wp_kses_post( (string) $component['text'] ) : '';
				$level = isset( $component['level'] ) ? strtolower( (string) $component['level'] ) : ( isset( $component['tag'] ) ? strtolower( (string) $component['tag'] ) : 'h2' );
				if ( ! in_array( $level, array( 'h1', 'h2', 'h3', 'h4', 'h5', 'h6' ), true ) ) {
					// Also accept a bare number 1-6.
					$level = preg_match( '/^[1-6]$/', $level ) ? 'h' . $level : 'h2';
				}
				$settings['title']       = $text;
				$settings['header_size'] = $level;
				break;

			case 'text':
				$content               = '';
				if ( isset( $component['content'] ) ) {
					$content = (string) $component['content'];
				} elseif ( isset( $component['text'] ) ) {
					$content = (string) $component['text'];
				} elseif ( isset( $component['html'] ) ) {
					$content = (string) $component['html'];
				}
				$settings['editor'] = wp_kses_post( $content );
				break;

			case 'image':
				$url = '';
				if ( ! empty( $component['url'] ) ) {
					$url = esc_url_raw( (string) $component['url'] );
				} elseif ( ! empty( $component['src'] ) ) {
					$url = esc_url_raw( (string) $component['src'] );
				}
				if ( '' === $url ) {
					$this->log_skip( 'image', 'UNSUPPORTED_COMPONENT', 'Image component had no valid URL and was skipped.' );
					return null;
				}
				$settings['image'] = array( 'id' => 0, 'url' => $url );
				$alt               = isset( $component['alt'] ) ? sanitize_text_field( (string) $component['alt'] ) : '';
				$this->log['notes'][] = sprintf( 'Image kept as remote URL in Phase 0 (media sideloading is a later phase): %s%s', $url, '' !== $alt ? ' (alt: ' . $alt . ')' : '' );
				break;

			case 'button':
			case 'link':
				$settings['text'] = isset( $component['text'] ) ? sanitize_text_field( (string) $component['text'] ) : '';
				$link_url         = '';
				if ( ! empty( $component['url'] ) ) {
					$link_url = esc_url_raw( (string) $component['url'] );
				} elseif ( ! empty( $component['href'] ) ) {
					$link_url = esc_url_raw( (string) $component['href'] );
				}
				$settings['link'] = array(
					'url'         => $link_url,
					'is_external' => '',
					'nofollow'    => '',
				);
				break;

			case 'video':
				$video_url = '';
				if ( ! empty( $component['src'] ) ) {
					$video_url = esc_url_raw( (string) $component['src'] );
				} elseif ( ! empty( $component['url'] ) ) {
					$video_url = esc_url_raw( (string) $component['url'] );
				}
				if ( '' === $video_url ) {
					$this->log_skip( 'video', 'UNSUPPORTED_COMPONENT', 'Video component had no valid URL and was skipped.' );
					return null;
				}
				$settings['video_type']   = 'hosted';
				$settings['hosted_url']   = array(
					'url'         => $video_url,
					'is_external' => '',
					'nofollow'    => '',
				);
				$settings['hosted_start'] = 0;
				$settings['hosted_end']   = 0;
				if ( ! empty( $component['poster'] ) ) {
					$settings['poster'] = array(
						'id'  => 0,
						'url' => esc_url_raw( (string) $component['poster'] ),
					);
				}
				break;

			case 'list':
				$items = array();
				if ( ( ! isset( $component['items'] ) || ! is_array( $component['items'] ) ) && isset( $component['children'] ) && is_array( $component['children'] ) ) {
					// Extension shape: list items arrive as child components.
					$component['items'] = array();
					foreach ( $component['children'] as $child ) {
						if ( is_array( $child ) && ! empty( $child['text'] ) ) {
							$component['items'][] = array( 'text' => (string) $child['text'] );
						}
					}
				}
				if ( isset( $component['items'] ) && is_array( $component['items'] ) ) {
					foreach ( $component['items'] as $item ) {
						$item_text = is_array( $item ) && isset( $item['text'] ) ? (string) $item['text'] : ( is_string( $item ) ? $item : '' );
						if ( '' === trim( $item_text ) ) {
							continue;
						}
						$items[] = array(
							'text'          => sanitize_text_field( $item_text ),
							'selected_icon' => array(
								'value'   => 'fas fa-check',
								'library' => 'fa-solid',
							),
						);
					}
				}
				if ( empty( $items ) ) {
					$this->log_skip( 'list', 'UNSUPPORTED_COMPONENT', 'List component had no usable items and was skipped.' );
					return null;
				}
				$settings['icon_list'] = $items;
				break;

			case 'divider':
				// No content settings needed in Phase 0.
				break;

			case 'spacer':
				$size                   = isset( $component['height'] ) ? absint( $component['height'] ) : 20;
				$settings['space']      = array(
					'unit'  => 'px',
					'size'  => max( 1, min( 500, $size ) ),
					'sizes' => array(),
				);
				break;

			case 'form':
				// Extension shape: form data lives in a "form" sub-record with
				// fields[] (width as width_percent) and submit_text.
				$form_data = ( isset( $component['form'] ) && is_array( $component['form'] ) ) ? $component['form'] : $component;
				$settings['form_name'] = isset( $form_data['name'] ) ? sanitize_text_field( (string) $form_data['name'] ) : 'PixelForge Form';
				$fields                = array();
				if ( isset( $form_data['fields'] ) && is_array( $form_data['fields'] ) ) {
					foreach ( $form_data['fields'] as $i => $field ) {
						if ( ! is_array( $field ) ) {
							continue;
						}
						$field_type = isset( $field['type'] ) ? sanitize_key( (string) $field['type'] ) : 'text';
						if ( ! in_array( $field_type, self::FORM_FIELD_TYPES, true ) ) {
							$field_type = 'text';
						}
						$label = isset( $field['label'] ) ? sanitize_text_field( (string) $field['label'] ) : '';
						$width = 100;
						if ( isset( $field['width'] ) ) {
							$width = absint( $field['width'] );
						} elseif ( isset( $field['width_percent'] ) ) {
							$width = absint( $field['width_percent'] );
						}
						$width = max( 10, min( 100, $width ) );
						$fields[] = array(
							'field_type'  => $field_type,
							'field_label' => $label,
							'placeholder' => isset( $field['placeholder'] ) ? sanitize_text_field( (string) $field['placeholder'] ) : '',
							'custom_id'   => 'pf_field_' . ( $i + 1 ),
							'required'    => ! empty( $field['required'] ) ? 'true' : '',
							'width'       => (string) $width,
						);
					}
				}
				if ( empty( $fields ) ) {
					$this->log_skip( 'form', 'UNSUPPORTED_COMPONENT', 'Form component had no usable fields and was skipped.' );
					return null;
				}
				$settings['form_fields'] = $fields;
				$settings['button_text'] = isset( $form_data['submit_text'] ) ? sanitize_text_field( (string) $form_data['submit_text'] ) : 'Submit';
				$this->log['notes'][]    = 'Form actions (email, webhook, redirect) are not copied from the source site and must be configured in Elementor after the build.';
				break;
		}

		$this->apply_custom_css_hint( $component, $settings );

		$this->log['widgets_used'][ $widget_type ] = isset( $this->log['widgets_used'][ $widget_type ] ) ? $this->log['widgets_used'][ $widget_type ] + 1 : 1;
		$this->log['widgets_total']++;

		return array(
			'id'         => $this->gen_id(),
			'elType'     => 'widget',
			'widgetType' => $widget_type,
			'settings'   => $settings,
			'elements'   => array(),
		);
	}

	/**
	 * Build one container node from a blueprint section, recursing one or
	 * more levels into nested "container" components.
	 *
	 * @param array    $section            Blueprint section record.
	 * @param string[] $registered_widgets Registered widgetTypes on target.
	 * @param bool     $is_inner           Whether this is an inner container.
	 * @param int      $depth              Current container nesting depth.
	 * @return array Elementor container node.
	 */
	private function build_container( array $section, array $registered_widgets, $is_inner = false, $depth = 0 ) {
		$settings = array();

		if ( isset( $section['layout'] ) && 'row' === $section['layout'] ) {
			$settings['flex_direction'] = 'row';
		}

		// Minimal native style mapping in Phase 0: a hex background color.
		// The extension emits computed styles under CSS property names
		// ("background-color"); a snake_case key is also accepted.
		$bg_value = '';
		if ( isset( $section['styles'] ) && is_array( $section['styles'] ) ) {
			if ( ! empty( $section['styles']['background-color'] ) ) {
				$bg_value = (string) $section['styles']['background-color'];
			} elseif ( ! empty( $section['styles']['background_color'] ) ) {
				$bg_value = (string) $section['styles']['background_color'];
			}
		}
		if ( '' !== $bg_value ) {
			$color = sanitize_hex_color( $bg_value );
			if ( $color ) {
				$settings['background_background'] = 'classic';
				$settings['background_color']      = $color;
			}
		}

		$this->apply_custom_css_hint( $section, $settings );

		$elements   = array();
		$components = array();
		if ( isset( $section['components'] ) && is_array( $section['components'] ) ) {
			$components = $section['components'];
		} elseif ( isset( $section['children'] ) && is_array( $section['children'] ) ) {
			$components = $section['children'];
		} elseif ( isset( $section['elements'] ) && is_array( $section['elements'] ) ) {
			$components = $section['elements'];
		} elseif ( isset( $section['root'] ) && is_array( $section['root'] ) ) {
			// Extension shape: a section carries one captured root component
			// whose children hold the section content.
			$components = array( $section['root'] );
		}

		foreach ( $components as $component ) {
			if ( ! is_array( $component ) ) {
				continue;
			}
			$ctype = isset( $component['type'] ) ? sanitize_key( (string) $component['type'] ) : '';
			if ( in_array( $ctype, array( 'container', 'section', 'card-group', 'faq', 'nav' ), true ) ) {
				if ( $depth >= 5 ) {
					$this->log_skip( 'container', 'UNSUPPORTED_COMPONENT', 'Container nesting deeper than 5 levels was skipped.' );
					continue;
				}
				$elements[] = $this->build_container( $component, $registered_widgets, true, $depth + 1 );
				continue;
			}
			$widget = $this->build_widget( $component, $registered_widgets );
			if ( null !== $widget ) {
				$elements[] = $widget;
			}
		}

		if ( ! $is_inner ) {
			$this->log['sections_built']++;
		}

		return array(
			'id'       => $this->gen_id(),
			'elType'   => 'container',
			'settings' => $settings,
			'elements' => $elements,
			'isInner'  => (bool) $is_inner,
		);
	}

	/**
	 * Save Elementor data to a page with backup, slashed write and
	 * read-back validation (spec Sections 8.5 and 14; the wp_slash rule is
	 * mandatory: without it WordPress strips backslashes and corrupts the
	 * stored JSON).
	 *
	 * @param int   $page_id  Target page ID.
	 * @param array $elements Elementor element tree.
	 * @return true|WP_Error
	 */
	public function save_elementor_data( $page_id, array $elements ) {
		$existing = get_post_meta( $page_id, '_elementor_data', true );

		// Backup first, always, with a timestamp.
		if ( is_string( $existing ) && '' !== $existing ) {
			update_post_meta(
				$page_id,
				'_pf_backup_elementor_data',
				array(
					'data'       => $existing,
					'backed_up'  => current_time( 'mysql', true ),
					'plugin_ver' => PIXELFORGE_VERSION,
				)
			);
		}

		$json = wp_json_encode( $elements );
		if ( false === $json ) {
			return new WP_Error( 'ELEMENTOR_BUILD_FAILED', __( 'Could not encode the Elementor data as JSON.', 'pixelforge' ), array( 'status' => 500 ) );
		}

		update_post_meta( $page_id, '_elementor_data', wp_slash( $json ) );

		// Read back and validate; restore the backup on failure.
		$saved   = get_post_meta( $page_id, '_elementor_data', true );
		$decoded = is_string( $saved ) ? json_decode( $saved, true ) : null;
		if ( JSON_ERROR_NONE !== json_last_error() || ! is_array( $decoded ) ) {
			if ( is_string( $existing ) && '' !== $existing ) {
				update_post_meta( $page_id, '_elementor_data', wp_slash( $existing ) );
			} else {
				delete_post_meta( $page_id, '_elementor_data' );
			}
			return new WP_Error( 'ELEMENTOR_BUILD_FAILED', __( 'Elementor data failed read-back validation and the previous value was restored.', 'pixelforge' ), array( 'status' => 500 ) );
		}

		update_post_meta( $page_id, '_elementor_edit_mode', 'builder' );
		update_post_meta( $page_id, '_elementor_template_type', 'wp-page' );
		update_post_meta( $page_id, '_wp_page_template', pixelforge_default_page_template() );

		// Clear Elementor render caches so the front end shows the new build.
		delete_post_meta( $page_id, '_elementor_element_cache' );
		delete_post_meta( $page_id, '_elementor_page_assets' );
		delete_post_meta( $page_id, '_elementor_css' );
		if ( class_exists( '\Elementor\Plugin' ) && isset( \Elementor\Plugin::$instance->files_manager ) ) {
			try {
				\Elementor\Plugin::$instance->files_manager->clear_cache();
			} catch ( Throwable $e ) {
				// Cache clearing is best effort; the data write already succeeded.
			}
		}

		return true;
	}

	/**
	 * Build a draft page from a stored blueprint (pages[0] only in Phase 0).
	 *
	 * @param int $blueprint_id Stored pf_blueprint post ID.
	 * @param int $page_id      Optional existing page to rebuild into.
	 * @return array|WP_Error Build log array on success, WP_Error on failure.
	 */
	public function build( $blueprint_id, $page_id = 0 ) {
		$this->id_counter = 0;
		$this->log        = array(
			'status'          => 'running',
			'blueprint_id'    => (int) $blueprint_id,
			'page_id'         => 0,
			'started_at'      => current_time( 'mysql', true ),
			'finished_at'     => '',
			'sections_built'  => 0,
			'widgets_total'   => 0,
			'widgets_used'    => array(),
			'skipped'         => array(),
			'recommendations' => array(),
			'notes'           => array(),
			'warnings'        => $this->preflight_warnings,
			'plugin_version'  => PIXELFORGE_VERSION,
		);

		if ( ! pixelforge_elementor_active() ) {
			$this->log['status'] = 'failed';
			return new WP_Error( 'ELEMENTOR_BUILD_FAILED', __( 'Elementor is not active on this site, so no page can be built.', 'pixelforge' ), array( 'status' => 424 ) );
		}

		$post = get_post( $blueprint_id );
		if ( ! $post || 'pf_blueprint' !== $post->post_type ) {
			$this->log['status'] = 'failed';
			return new WP_Error( 'BLUEPRINT_INVALID', __( 'Blueprint not found.', 'pixelforge' ), array( 'status' => 404 ) );
		}

		$raw = get_post_meta( $blueprint_id, '_pf_blueprint_json', true );
		if ( ! is_string( $raw ) || '' === $raw ) {
			// Fallback: the blueprint JSON may live in the post content.
			$raw = $post->post_content;
		}
		$blueprint = json_decode( (string) $raw, true );
		if ( ! is_array( $blueprint ) || empty( $blueprint['pages'][0] ) || ! is_array( $blueprint['pages'][0] ) ) {
			$this->log['status'] = 'failed';
			return new WP_Error( 'BLUEPRINT_INVALID', __( 'Stored blueprint could not be decoded or has no first page.', 'pixelforge' ), array( 'status' => 400 ) );
		}

		$registered = $this->registered_widget_types();
		if ( empty( $registered ) ) {
			$this->log['status'] = 'failed';
			return new WP_Error( 'ELEMENTOR_BUILD_FAILED', __( 'Could not read the Elementor widget registry on this site.', 'pixelforge' ), array( 'status' => 500 ) );
		}

		$page_blueprint = $blueprint['pages'][0];
		$sections       = isset( $page_blueprint['sections'] ) && is_array( $page_blueprint['sections'] ) ? $page_blueprint['sections'] : array();

		$elements = array();
		foreach ( $sections as $section ) {
			if ( is_array( $section ) ) {
				$elements[] = $this->build_container( $section, $registered, false, 0 );
			}
		}

		$title = '';
		if ( ! empty( $blueprint['source']['title'] ) ) {
			$title = sanitize_text_field( (string) $blueprint['source']['title'] );
		}
		if ( '' === $title ) {
			$title = __( 'PixelForge Import', 'pixelforge' );
		}

		// Create the draft page, or rebuild into the requested existing page.
		if ( $page_id > 0 ) {
			$target = get_post( $page_id );
			if ( ! $target || 'page' !== $target->post_type ) {
				$this->log['status'] = 'failed';
				return new WP_Error( 'ELEMENTOR_BUILD_FAILED', __( 'Target page not found.', 'pixelforge' ), array( 'status' => 404 ) );
			}
		} else {
			$page_id = wp_insert_post(
				array(
					'post_type'   => 'page',
					'post_status' => 'draft',
					'post_title'  => $title,
				),
				true
			);
			if ( is_wp_error( $page_id ) ) {
				$this->log['status'] = 'failed';
				return new WP_Error( 'ELEMENTOR_BUILD_FAILED', __( 'Could not create the draft page.', 'pixelforge' ), array( 'status' => 500 ) );
			}
		}
		$this->log['page_id'] = (int) $page_id;

		$saved = $this->save_elementor_data( (int) $page_id, $elements );
		if ( is_wp_error( $saved ) ) {
			$this->log['status']      = 'failed';
			$this->log['finished_at'] = current_time( 'mysql', true );
			update_post_meta( (int) $page_id, '_pf_build_log', $this->log );
			return $saved;
		}

		if ( count( $blueprint['pages'] ) > 1 ) {
			$this->log['notes'][] = sprintf( 'Phase 0 builds only the first page; %d additional page(s) in this blueprint were not built.', count( $blueprint['pages'] ) - 1 );
		}
		if ( ! empty( $blueprint['limitations'] ) && is_array( $blueprint['limitations'] ) ) {
			foreach ( $blueprint['limitations'] as $limitation ) {
				if ( is_string( $limitation ) && '' !== trim( $limitation ) ) {
					$this->log['notes'][] = 'Blueprint limitation: ' . sanitize_text_field( $limitation );
				}
			}
		}

		$this->log['status']      = 'completed';
		$this->log['finished_at'] = current_time( 'mysql', true );

		update_post_meta( (int) $page_id, '_pf_build_log', $this->log );
		update_post_meta( (int) $blueprint_id, '_pf_last_build_page_id', (int) $page_id );
		update_post_meta( (int) $blueprint_id, '_pf_last_build_log', $this->log );

		return $this->log;
	}
}
