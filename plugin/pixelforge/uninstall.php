<?php
/**
 * PixelForge uninstall: remove plugin options.
 *
 * Stored blueprints (pf_blueprint posts), built pages and their build logs
 * are intentionally left in place; deleting content the admin may still
 * need is left to the admin.
 *
 * @package PixelForge
 */

if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	exit;
}

delete_option( 'pixelforge_pairing_token_hash' );
delete_option( 'pixelforge_default_template' );
