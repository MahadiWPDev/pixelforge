<?php
/**
 * Plugin Name:       PixelForge
 * Plugin URI:        https://github.com/MahadiWPDev/pixelforge
 * Description:       Any Website to Native Elementor Converter companion plugin. Receives a Design Blueprint from the PixelForge Chrome extension and rebuilds it as an editable Elementor page using native containers and native widgets only. The HTML widget is never used.
 * Version:           0.0.02
 * Author:            MD Hasan Mahadi
 * Author URI:        https://github.com/MahadiWPDev
 * License:           GPLv2 or later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       pixelforge
 * Domain Path:       /languages
 * Requires at least: 6.0
 * Requires PHP:      7.4
 *
 * @package PixelForge
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit; // No direct access.
}

define( 'PIXELFORGE_VERSION', '0.0.02' );
define( 'PIXELFORGE_FILE', __FILE__ );
define( 'PIXELFORGE_DIR', plugin_dir_path( __FILE__ ) );
define( 'PIXELFORGE_URL', plugin_dir_url( __FILE__ ) );

define( 'PIXELFORGE_OPTION_TOKEN_HASH', 'pixelforge_pairing_token_hash' );
define( 'PIXELFORGE_OPTION_TEMPLATE', 'pixelforge_default_template' );

define( 'PIXELFORGE_TEMPLATE_FULL_WIDTH', 'elementor_header_footer' );
define( 'PIXELFORGE_TEMPLATE_CANVAS', 'elementor_canvas' );

/**
 * Elementor / Elementor Pro versions PixelForge has been verified against
 * (working plan v3, Section 2: versions outside the tested list get a
 * preflight warning). Both lists start EMPTY on purpose: no real version
 * testing has happened yet, so the preflight reports
 * tested_version_match as 'untested' rather than claiming coverage the
 * plugin does not have. Fill these in as versions are actually tested
 * (plan Phase 6 hardening).
 */
define( 'PIXELFORGE_TESTED_ELEMENTOR_VERSIONS', array( '4.4.3' ) ); // 4.4.3 free: full Phase 0 test passed 2026-12-09 (WordPress 7.2, SQLite test site).
define( 'PIXELFORGE_TESTED_ELEMENTOR_PRO_VERSIONS', array() );

require_once PIXELFORGE_DIR . 'includes/class-preflight.php';
require_once PIXELFORGE_DIR . 'includes/class-admin.php';
require_once PIXELFORGE_DIR . 'includes/class-blueprint-validator.php';
require_once PIXELFORGE_DIR . 'includes/class-builder.php';
require_once PIXELFORGE_DIR . 'includes/class-rest.php';

/**
 * Register the private blueprint storage post type.
 */
function pixelforge_register_blueprint_post_type() {
	register_post_type(
		'pf_blueprint',
		array(
			'labels'              => array(
				'name'          => __( 'PixelForge Blueprints', 'pixelforge' ),
				'singular_name' => __( 'PixelForge Blueprint', 'pixelforge' ),
			),
			'public'              => false,
			'publicly_queryable'  => false,
			'exclude_from_search' => true,
			'show_ui'             => false,
			'show_in_menu'        => false,
			'show_in_rest'        => false,
			'has_archive'         => false,
			'rewrite'             => false,
			'query_var'           => false,
			'capability_type'     => 'post',
			'map_meta_cap'        => true,
			'supports'            => array( 'title' ),
		)
	);
}
add_action( 'init', 'pixelforge_register_blueprint_post_type' );

/**
 * Allowed page template values for built pages.
 *
 * @return string[]
 */
function pixelforge_allowed_page_templates() {
	return array( PIXELFORGE_TEMPLATE_FULL_WIDTH, PIXELFORGE_TEMPLATE_CANVAS );
}

/**
 * The configured default page template, validated against the allowlist.
 *
 * @return string
 */
function pixelforge_default_page_template() {
	$template = get_option( PIXELFORGE_OPTION_TEMPLATE, PIXELFORGE_TEMPLATE_FULL_WIDTH );
	if ( ! in_array( $template, pixelforge_allowed_page_templates(), true ) ) {
		$template = PIXELFORGE_TEMPLATE_FULL_WIDTH;
	}
	return $template;
}

/**
 * Whether Elementor is loaded on this site.
 *
 * @return bool
 */
function pixelforge_elementor_active() {
	return did_action( 'elementor/loaded' ) || class_exists( '\Elementor\Plugin' );
}

/**
 * Whether Elementor Pro is active on this site.
 *
 * @return bool
 */
function pixelforge_elementor_pro_active() {
	return defined( 'ELEMENTOR_PRO_VERSION' ) || class_exists( '\ElementorPro\Plugin' );
}

/**
 * Activation: defaults + post type registration + rewrite flush.
 */
function pixelforge_activate() {
	if ( false === get_option( PIXELFORGE_OPTION_TEMPLATE, false ) ) {
		add_option( PIXELFORGE_OPTION_TEMPLATE, PIXELFORGE_TEMPLATE_FULL_WIDTH );
	}
	pixelforge_register_blueprint_post_type();
	flush_rewrite_rules();
}
register_activation_hook( __FILE__, 'pixelforge_activate' );

/**
 * Deactivation: rewrite flush only. Stored blueprints, build logs and the
 * pairing token hash are kept so reactivation does not lose work; they are
 * removed by uninstall.php instead.
 */
function pixelforge_deactivate() {
	flush_rewrite_rules();
}
register_deactivation_hook( __FILE__, 'pixelforge_deactivate' );

/**
 * Boot the plugin components.
 */
function pixelforge_init() {
	new PixelForge_Admin();
	new PixelForge_REST();
}
add_action( 'plugins_loaded', 'pixelforge_init' );
