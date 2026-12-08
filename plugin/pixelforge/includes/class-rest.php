<?php
/**
 * PixelForge REST API (namespace pixelforge/v1).
 *
 * Phase 0 endpoints:
 *   GET  /capabilities  Site and Elementor capability report.
 *   POST /blueprint     Validate and store a Design Blueprint.
 *   POST /build         Build one draft Elementor page from a blueprint.
 *   GET  /jobs/{id}     Build log for a built page or blueprint.
 *
 * Every route is protected by a permission_callback that checks the
 * X-PixelForge-Token header against the stored token hash with
 * hash_equals(). A logged-in administrator (manage_options) may also call
 * the routes without the token, which makes manual testing easier.
 *
 * @package PixelForge
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class PixelForge_REST {

	const NAMESPACE = 'pixelforge/v1';

	public function __construct() {
		add_action( 'rest_api_init', array( $this, 'register_routes' ) );
	}

	/**
	 * Register the Phase 0 routes.
	 */
	public function register_routes() {
		register_rest_route(
			self::NAMESPACE,
			'/capabilities',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $this, 'handle_capabilities' ),
				'permission_callback' => array( $this, 'check_permission' ),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/blueprint',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'handle_blueprint' ),
				'permission_callback' => array( $this, 'check_permission' ),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/build',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'handle_build' ),
				'permission_callback' => array( $this, 'check_permission' ),
				'args'                => array(
					'blueprint_id' => array(
						'required'          => true,
						'type'              => 'integer',
						'sanitize_callback' => 'absint',
					),
					'page_id'      => array(
						'required'          => false,
						'type'              => 'integer',
						'sanitize_callback' => 'absint',
					),
				),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/jobs/(?P<id>\d+)',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $this, 'handle_job' ),
				'permission_callback' => array( $this, 'check_permission' ),
				'args'                => array(
					'id' => array(
						'required'          => true,
						'type'              => 'integer',
						'sanitize_callback' => 'absint',
					),
				),
			)
		);
	}

	/**
	 * Permission check shared by every route.
	 *
	 * Passes for a logged-in administrator, or when the request carries an
	 * X-PixelForge-Token header whose SHA-256 hash matches the stored hash
	 * (compared with hash_equals to avoid timing leaks).
	 *
	 * @param WP_REST_Request $request Incoming request.
	 * @return true|WP_Error
	 */
	public function check_permission( $request ) {
		if ( current_user_can( 'manage_options' ) ) {
			return true;
		}

		$stored_hash = get_option( PIXELFORGE_OPTION_TOKEN_HASH, '' );
		if ( ! is_string( $stored_hash ) || '' === $stored_hash ) {
			return new WP_Error( 'PIXELFORGE_NO_TOKEN', __( 'No PixelForge pairing token is configured on this site. Generate one in Settings > PixelForge.', 'pixelforge' ), array( 'status' => 401 ) );
		}

		$provided = $request->get_header( 'x-pixelforge-token' );
		if ( ! is_string( $provided ) || '' === $provided ) {
			return new WP_Error( 'PIXELFORGE_UNAUTHORIZED', __( 'Missing X-PixelForge-Token header.', 'pixelforge' ), array( 'status' => 401 ) );
		}

		if ( ! hash_equals( $stored_hash, hash( 'sha256', $provided ) ) ) {
			return new WP_Error( 'PIXELFORGE_UNAUTHORIZED', __( 'Invalid PixelForge pairing token.', 'pixelforge' ), array( 'status' => 403 ) );
		}

		return true;
	}

	/**
	 * GET /capabilities
	 *
	 * Reports the site environment and, when Elementor is active, the full
	 * list of registered widget types read dynamically from the Elementor
	 * widget manager (never hardcoded). When Elementor is not active the
	 * payload still returns, with a clear ELEMENTOR_NOT_ACTIVE error entry
	 * instead of a crash.
	 *
	 * The payload also carries the preflight summary (see
	 * pixelforge_preflight()): the top-level 'atomic_editor' field
	 * (true/false/'unknown') and a 'preflight' block with classic_ready,
	 * tested_version_match, missing_classic_widgets and warnings.
	 * PixelForge builds Classic Elementor only; Atomic is never written.
	 *
	 * @param WP_REST_Request $request Incoming request.
	 * @return WP_REST_Response
	 */
	public function handle_capabilities( $request ) {
		$elementor_active = pixelforge_elementor_active();
		$pro_active       = pixelforge_elementor_pro_active();
		$preflight        = pixelforge_preflight();

		$data = array(
			'plugin'           => 'PixelForge',
			'plugin_version'   => PIXELFORGE_VERSION,
			'wordpress_version' => get_bloginfo( 'version' ),
			'atomic_editor'    => $preflight['atomic_editor'],
			'preflight'        => array(
				'classic_ready'           => $preflight['classic_ready'],
				'tested_version_match'    => $preflight['tested_version_match'],
				'missing_classic_widgets' => $preflight['missing_classic_widgets'],
				'warnings'                => $preflight['warnings'],
			),
			'elementor'        => array(
				'active'  => $elementor_active,
				'version' => defined( 'ELEMENTOR_VERSION' ) ? ELEMENTOR_VERSION : null,
			),
			'elementor_pro'    => array(
				'active'  => $pro_active,
				'version' => defined( 'ELEMENTOR_PRO_VERSION' ) ? ELEMENTOR_PRO_VERSION : null,
			),
			'flexbox_containers' => $this->flexbox_containers_status( $elementor_active ),
			'woocommerce'      => array(
				'active' => class_exists( 'WooCommerce' ),
			),
			'widgets'          => array(),
			'error'            => null,
		);

		if ( ! $elementor_active ) {
			$data['error'] = array(
				'code'    => 'ELEMENTOR_NOT_ACTIVE',
				'message' => 'Elementor is not active on this site. Activate Elementor before sending blueprints or builds.',
			);
			return rest_ensure_response( $data );
		}

		try {
			$widgets = \Elementor\Plugin::$instance->widgets_manager->get_widget_types();
			if ( is_array( $widgets ) ) {
				foreach ( $widgets as $name => $widget ) {
					$data['widgets'][] = array(
						'name'  => is_string( $name ) ? $name : $widget->get_name(),
						'title' => $widget->get_title(),
					);
				}
			}
		} catch ( Throwable $e ) {
			$data['error'] = array(
				'code'    => 'WIDGET_UNAVAILABLE',
				'message' => 'The Elementor widget registry could not be read on this install.',
			);
		}

		return rest_ensure_response( $data );
	}

	/**
	 * Flexbox Containers feature status, when Elementor exposes it.
	 *
	 * @param bool $elementor_active Whether Elementor is active.
	 * @return bool|string true/false, or 'unknown' when not readable.
	 */
	private function flexbox_containers_status( $elementor_active ) {
		if ( ! $elementor_active || ! isset( \Elementor\Plugin::$instance->experiments ) ) {
			return 'unknown';
		}
		try {
			$experiments = \Elementor\Plugin::$instance->experiments;
			if ( method_exists( $experiments, 'is_feature_active' ) ) {
				return (bool) $experiments->is_feature_active( 'container' );
			}
		} catch ( Throwable $e ) {
			return 'unknown';
		}
		return 'unknown';
	}

	/**
	 * POST /blueprint
	 *
	 * Validates the raw body against the Blueprint contract and stores it
	 * as a private pf_blueprint entry. The full JSON is kept in post meta
	 * (written with wp_slash, the same rule as _elementor_data); the post
	 * content holds a short human summary.
	 *
	 * @param WP_REST_Request $request Incoming request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function handle_blueprint( $request ) {
		$validator = new PixelForge_Blueprint_Validator();
		$blueprint = $validator->validate_raw( (string) $request->get_body() );
		if ( is_wp_error( $blueprint ) ) {
			return $blueprint;
		}

		$summary = $validator->summarize( $blueprint );

		$title = '';
		if ( ! empty( $blueprint['source']['title'] ) ) {
			$title = sanitize_text_field( (string) $blueprint['source']['title'] );
		}
		if ( '' === $title ) {
			$title = __( 'PixelForge Blueprint', 'pixelforge' );
		}

		$post_id = wp_insert_post(
			array(
				'post_type'    => 'pf_blueprint',
				'post_status'  => 'private',
				'post_title'   => $title,
				'post_content' => sprintf(
					'PixelForge blueprint for %s. Pages: %d. Sections: %d. Assets: %d. Full JSON is stored in the _pf_blueprint_json post meta.',
					esc_url_raw( (string) $blueprint['source']['url'] ),
					$summary['pages'],
					$summary['sections'],
					$summary['assets']
				),
			),
			true
		);

		if ( is_wp_error( $post_id ) ) {
			return new WP_Error( 'BLUEPRINT_INVALID', __( 'The blueprint was valid but could not be stored.', 'pixelforge' ), array( 'status' => 500 ) );
		}

		$json = wp_json_encode( $blueprint );
		if ( false !== $json ) {
			update_post_meta( $post_id, '_pf_blueprint_json', wp_slash( $json ) );
		}
		update_post_meta( $post_id, '_pf_source_url', esc_url_raw( (string) $blueprint['source']['url'] ) );
		update_post_meta( $post_id, '_pf_schema_version', PixelForge_Blueprint_Validator::SCHEMA_VERSION );
		if ( ! empty( $blueprint['capture_id'] ) ) {
			update_post_meta( $post_id, '_pf_capture_id', sanitize_text_field( (string) $blueprint['capture_id'] ) );
		}
		update_post_meta( $post_id, '_pf_sections_count', $summary['sections'] );
		update_post_meta( $post_id, '_pf_assets_count', $summary['assets'] );

		return rest_ensure_response(
			array(
				'id'      => (int) $post_id,
				'summary' => $summary,
				'source'  => array(
					'url'   => esc_url_raw( (string) $blueprint['source']['url'] ),
					'title' => $title,
				),
			)
		);
	}

	/**
	 * POST /build
	 *
	 * Runs the preflight first (working plan v3, Section 2). When the
	 * Atomic Editor is detected active, the build is refused BEFORE any
	 * page is created or written, with code ATOMIC_EDITOR_ACTIVE and
	 * HTTP 409; the refusal lives in the response only, because no page
	 * exists to hold a build log. When detection is 'unknown', the build
	 * proceeds and the preflight warnings are recorded in the build log.
	 *
	 * @param WP_REST_Request $request Incoming request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function handle_build( $request ) {
		$blueprint_id = absint( $request->get_param( 'blueprint_id' ) );
		$page_id      = absint( $request->get_param( 'page_id' ) );

		$preflight = pixelforge_preflight();
		if ( true === $preflight['atomic_editor'] ) {
			return new WP_Error(
				'ATOMIC_EDITOR_ACTIVE',
				__( 'Atomic Editor appears to be active on this site. PixelForge builds Classic Elementor only, so the build was refused before any page was created. Turn Atomic Editor off in WP Admin > Elementor > Editor > Settings, the plugin never changes this setting itself.', 'pixelforge' ),
				array( 'status' => 409 )
			);
		}

		$builder = new PixelForge_Builder();
		$builder->set_preflight_warnings( $preflight['warnings'] );
		$log = $builder->build( $blueprint_id, $page_id );
		if ( is_wp_error( $log ) ) {
			return $log;
		}

		return rest_ensure_response(
			array(
				'status'       => $log['status'],
				'blueprint_id' => $log['blueprint_id'],
				'page_id'      => $log['page_id'],
				'edit_link'    => get_edit_post_link( $log['page_id'], 'raw' ),
				'log'          => $log,
			)
		);
	}

	/**
	 * GET /jobs/{id}
	 *
	 * The id may be a built page ID (its own build log) or a blueprint ID
	 * (its most recent build log).
	 *
	 * @param WP_REST_Request $request Incoming request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function handle_job( $request ) {
		$id   = absint( $request->get_param( 'id' ) );
		$post = get_post( $id );

		if ( $post && 'page' === $post->post_type ) {
			$log = get_post_meta( $id, '_pf_build_log', true );
			if ( is_array( $log ) && ! empty( $log ) ) {
				return rest_ensure_response( array( 'id' => $id, 'kind' => 'page', 'log' => $log ) );
			}
		}

		if ( $post && 'pf_blueprint' === $post->post_type ) {
			$log = get_post_meta( $id, '_pf_last_build_log', true );
			if ( is_array( $log ) && ! empty( $log ) ) {
				return rest_ensure_response( array( 'id' => $id, 'kind' => 'blueprint', 'log' => $log ) );
			}
		}

		return new WP_Error( 'JOB_NOT_FOUND', __( 'No PixelForge build log exists for this ID.', 'pixelforge' ), array( 'status' => 404 ) );
	}
}
