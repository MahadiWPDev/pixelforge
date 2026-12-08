<?php
/**
 * PixelForge Preflight checks.
 *
 * PixelForge builds Classic Elementor only (working plan v3, Sections 1
 * and 2). Atomic Editor elements, classes and variables are never written.
 * This file detects whether the Atomic Editor appears to be active on the
 * target site and summarises whether the site is ready for a Classic build.
 *
 * Detection is read-only and fully defensive: every Elementor call is
 * guarded with class_exists / method_exists / try-catch so the plugin can
 * never fatal on an Elementor version it does not know. The plugin NEVER
 * changes any Elementor setting; turning Atomic Editor off is the site
 * admin's job (WP Admin > Elementor > Editor > Settings).
 *
 * Note on the plan's test page check: working plan v3 Section 2 also asks
 * for a small test page (container + heading) to be created during
 * preflight to prove Classic rendering. That is intentionally NOT done in
 * Phase 0; no test pages are created here. It is a later refinement. The
 * Phase 0 smoke check below only reads the widget registry.
 *
 * @package PixelForge
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Names of the registered Elementor widget types on this install.
 *
 * @return string[]|null List of widget type names, or null when the
 *                       Elementor widget registry cannot be read at all.
 */
function pixelforge_registered_widget_type_names() {
	if ( ! class_exists( '\Elementor\Plugin' ) ) {
		return null;
	}
	try {
		$instance = \Elementor\Plugin::$instance;
		if ( ! $instance || ! isset( $instance->widgets_manager ) ) {
			return null;
		}
		$manager = $instance->widgets_manager;
		if ( ! is_object( $manager ) || ! method_exists( $manager, 'get_widget_types' ) ) {
			return null;
		}
		$widgets = $manager->get_widget_types();
		if ( ! is_array( $widgets ) ) {
			return null;
		}
		$names = array();
		foreach ( $widgets as $name => $widget ) {
			if ( is_string( $name ) && '' !== $name ) {
				$names[] = $name;
			} elseif ( is_object( $widget ) && method_exists( $widget, 'get_name' ) ) {
				$names[] = (string) $widget->get_name();
			}
		}
		return $names;
	} catch ( Throwable $e ) {
		return null;
	}
}

/**
 * Whether the Atomic Editor appears to be active on this site.
 *
 * Primary signal: the Elementor experiments manager feature flag
 * 'e_atomic_elements'. Supporting fallback, used only when the
 * experiments check is unavailable: the widget registry is scanned for
 * atomic element types, which are the registered widget types whose names
 * start with 'e-' (for example 'e-heading', 'e-text', 'e-image'); those
 * types are only registered while the Atomic editor is enabled.
 *
 * @return bool|string true when Atomic appears active, false when it
 *                     appears inactive, 'unknown' when neither signal
 *                     could be read.
 */
function pixelforge_atomic_editor_active() {
	if ( ! pixelforge_elementor_active() ) {
		return 'unknown';
	}

	// (a) Experiments manager feature flag.
	if ( class_exists( '\Elementor\Plugin' ) ) {
		try {
			$instance = \Elementor\Plugin::$instance;
			if ( $instance && isset( $instance->experiments ) ) {
				$experiments = $instance->experiments;
				if ( is_object( $experiments ) && method_exists( $experiments, 'is_feature_active' ) ) {
					return $experiments->is_feature_active( 'e_atomic_elements' ) ? true : false;
				}
			}
		} catch ( Throwable $e ) {
			// Fall through to the registry scan.
		}
	}

	// (b) Widget registry scan for atomic ('e-' prefixed) element types.
	$names = pixelforge_registered_widget_type_names();
	if ( is_array( $names ) ) {
		foreach ( $names as $name ) {
			if ( 0 === strpos( (string) $name, 'e-' ) ) {
				return true;
			}
		}
		return false;
	}

	return 'unknown';
}

/**
 * Whether the Elementor (and, when active, Elementor Pro) version on this
 * site is in the plugin's tested-version list.
 *
 * The lists (PIXELFORGE_TESTED_ELEMENTOR_VERSIONS and
 * PIXELFORGE_TESTED_ELEMENTOR_PRO_VERSIONS in pixelforge.php) start empty:
 * until real version testing happens, this honestly reports 'untested'
 * instead of claiming coverage the plugin does not have.
 *
 * @return bool|string true on a tested match, false when tested lists
 *                     exist and the running version is not in them,
 *                     'untested' when there is nothing to match against.
 */
function pixelforge_tested_version_match() {
	$tested_core = defined( 'PIXELFORGE_TESTED_ELEMENTOR_VERSIONS' ) && is_array( PIXELFORGE_TESTED_ELEMENTOR_VERSIONS ) ? PIXELFORGE_TESTED_ELEMENTOR_VERSIONS : array();
	$tested_pro  = defined( 'PIXELFORGE_TESTED_ELEMENTOR_PRO_VERSIONS' ) && is_array( PIXELFORGE_TESTED_ELEMENTOR_PRO_VERSIONS ) ? PIXELFORGE_TESTED_ELEMENTOR_PRO_VERSIONS : array();

	if ( empty( $tested_core ) && empty( $tested_pro ) ) {
		return 'untested';
	}

	if ( ! empty( $tested_core ) ) {
		if ( ! defined( 'ELEMENTOR_VERSION' ) ) {
			return 'untested';
		}
		if ( ! in_array( ELEMENTOR_VERSION, $tested_core, true ) ) {
			return false;
		}
	}

	if ( ! empty( $tested_pro ) && pixelforge_elementor_pro_active() ) {
		if ( ! defined( 'ELEMENTOR_PRO_VERSION' ) ) {
			return 'untested';
		}
		if ( ! in_array( ELEMENTOR_PRO_VERSION, $tested_pro, true ) ) {
			return false;
		}
	}

	return true;
}

/**
 * Run the full preflight and return a summary.
 *
 * @return array {
 *     @type bool|string $atomic_editor         true, false, or 'unknown'.
 *     @type bool        $classic_ready         Elementor active, Atomic off,
 *                                              and all required classic
 *                                              widgets registered.
 *     @type bool|string $tested_version_match  true, false, or 'untested'.
 *     @type string|null $elementor_version     Running Elementor version.
 *     @type string|null $elementor_pro_version Running Elementor Pro version.
 *     @type string[]    $missing_classic_widgets Required classic widgets
 *                                              that are not registered.
 *     @type string[]    $warnings              Human readable warnings.
 * }
 */
function pixelforge_preflight() {
	$warnings         = array();
	$elementor_active = pixelforge_elementor_active();

	$atomic = $elementor_active ? pixelforge_atomic_editor_active() : 'unknown';

	// Mini Classic smoke check (registry read only; see the file header
	// note about the plan's deferred test page render check).
	$required_classic = array( 'heading', 'text-editor', 'image', 'button' );
	$missing          = array();
	if ( $elementor_active ) {
		$names = pixelforge_registered_widget_type_names();
		if ( is_array( $names ) ) {
			foreach ( $required_classic as $required ) {
				if ( ! in_array( $required, $names, true ) ) {
					$missing[] = $required;
				}
			}
		} else {
			$warnings[] = __( 'The Elementor widget registry could not be read, so the Classic widget smoke check was skipped.', 'pixelforge' );
		}
	}

	if ( ! $elementor_active ) {
		$warnings[] = __( 'Elementor is not active on this site.', 'pixelforge' );
	}

	if ( true === $atomic ) {
		$warnings[] = __( 'Atomic Editor appears to be active on this site. PixelForge builds Classic Elementor only. Turn Atomic Editor off in WP Admin > Elementor > Editor > Settings, the plugin never changes this setting itself.', 'pixelforge' );
	} elseif ( 'unknown' === $atomic && $elementor_active ) {
		$warnings[] = __( 'PixelForge could not determine whether the Atomic Editor is active on this site. Builds will proceed, but confirm Atomic Editor is off in WP Admin > Elementor > Editor > Settings before relying on the result.', 'pixelforge' );
	}

	if ( ! empty( $missing ) ) {
		$warnings[] = sprintf(
			/* translators: %s: comma separated widget type names. */
			__( 'These classic Elementor widgets are not registered on this site: %s. Components that need them will be skipped during the build.', 'pixelforge' ),
			implode( ', ', $missing )
		);
	}

	$tested_match = pixelforge_tested_version_match();
	if ( false === $tested_match ) {
		$warnings[] = __( 'The Elementor version on this site is not in the list of versions PixelForge has been tested with. Builds may still work, but treat the result as unverified.', 'pixelforge' );
	}

	return array(
		'atomic_editor'           => $atomic,
		'classic_ready'           => (bool) ( $elementor_active && false === $atomic && empty( $missing ) ),
		'tested_version_match'    => $tested_match,
		'elementor_version'       => defined( 'ELEMENTOR_VERSION' ) ? ELEMENTOR_VERSION : null,
		'elementor_pro_version'   => defined( 'ELEMENTOR_PRO_VERSION' ) ? ELEMENTOR_PRO_VERSION : null,
		'missing_classic_widgets' => $missing,
		'warnings'                => $warnings,
	);
}
