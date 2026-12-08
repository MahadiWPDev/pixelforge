<?php
/**
 * PixelForge Blueprint validation.
 *
 * Validates an incoming Design Blueprint against the V2.0 contract
 * (spec Section 9) before anything is stored or built. All blueprint
 * content is treated as untrusted data.
 *
 * @package PixelForge
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class PixelForge_Blueprint_Validator {

	/** Maximum accepted blueprint payload size: 5 MB (spec Section 14). */
	const MAX_BYTES = 5242880; // 5 * 1024 * 1024.

	/** Maximum nesting depth accepted anywhere in the blueprint tree. */
	const MAX_DEPTH = 20;

	/** The only Blueprint schema version this plugin understands. */
	const SCHEMA_VERSION = '1.0';

	/**
	 * Measure the maximum nesting depth of a decoded JSON value.
	 *
	 * @param mixed $value Decoded JSON value.
	 * @param int   $depth Current depth.
	 * @return int
	 */
	private function max_depth( $value, $depth = 1 ) {
		if ( ! is_array( $value ) || empty( $value ) ) {
			return $depth;
		}
		$max = $depth;
		foreach ( $value as $child ) {
			$child_depth = $this->max_depth( $child, $depth + 1 );
			if ( $child_depth > $max ) {
				$max = $child_depth;
			}
		}
		return $max;
	}

	/**
	 * Validate a raw request body as a Blueprint.
	 *
	 * @param string $raw_body Raw JSON request body.
	 * @return array|WP_Error Decoded blueprint array on success, WP_Error with
	 *                        code BLUEPRINT_INVALID on failure.
	 */
	public function validate_raw( $raw_body ) {
		if ( ! is_string( $raw_body ) || '' === trim( $raw_body ) ) {
			return new WP_Error( 'BLUEPRINT_INVALID', __( 'Empty request body. A Blueprint JSON document is required.', 'pixelforge' ), array( 'status' => 400 ) );
		}

		if ( strlen( $raw_body ) > self::MAX_BYTES ) {
			return new WP_Error( 'BLUEPRINT_INVALID', __( 'Blueprint payload exceeds the 5 MB limit.', 'pixelforge' ), array( 'status' => 413 ) );
		}

		$blueprint = json_decode( $raw_body, true );
		if ( JSON_ERROR_NONE !== json_last_error() || ! is_array( $blueprint ) ) {
			return new WP_Error( 'BLUEPRINT_INVALID', __( 'Request body is not valid JSON.', 'pixelforge' ), array( 'status' => 400 ) );
		}

		$result = $this->validate( $blueprint );
		if ( is_wp_error( $result ) ) {
			return $result;
		}

		return $blueprint;
	}

	/**
	 * Validate a decoded Blueprint array against the contract.
	 *
	 * Required: schema_version === "1.0", source.url a valid http(s) URL,
	 * pages a non-empty array, every page carrying a sections array, and the
	 * whole tree within the nesting depth cap.
	 *
	 * @param mixed $blueprint Decoded blueprint value.
	 * @return true|WP_Error
	 */
	public function validate( $blueprint ) {
		if ( ! is_array( $blueprint ) ) {
			return new WP_Error( 'BLUEPRINT_INVALID', __( 'Blueprint must be a JSON object.', 'pixelforge' ), array( 'status' => 400 ) );
		}

		if ( $this->max_depth( $blueprint ) > self::MAX_DEPTH ) {
			return new WP_Error( 'BLUEPRINT_INVALID', __( 'Blueprint nesting exceeds the maximum allowed depth.', 'pixelforge' ), array( 'status' => 400 ) );
		}

		if ( ! isset( $blueprint['schema_version'] ) || self::SCHEMA_VERSION !== (string) $blueprint['schema_version'] ) {
			return new WP_Error( 'BLUEPRINT_INVALID', __( 'Blueprint schema_version must be "1.0".', 'pixelforge' ), array( 'status' => 400 ) );
		}

		if ( ! isset( $blueprint['source'] ) || ! is_array( $blueprint['source'] ) || empty( $blueprint['source']['url'] ) ) {
			return new WP_Error( 'BLUEPRINT_INVALID', __( 'Blueprint source.url is required.', 'pixelforge' ), array( 'status' => 400 ) );
		}

		$source_url = $blueprint['source']['url'];
		if ( ! is_string( $source_url ) || ! $this->is_valid_http_url( $source_url ) ) {
			return new WP_Error( 'BLUEPRINT_INVALID', __( 'Blueprint source.url must be a valid http or https URL.', 'pixelforge' ), array( 'status' => 400 ) );
		}

		if ( ! isset( $blueprint['pages'] ) || ! is_array( $blueprint['pages'] ) || empty( $blueprint['pages'] ) ) {
			return new WP_Error( 'BLUEPRINT_INVALID', __( 'Blueprint pages must be a non-empty array.', 'pixelforge' ), array( 'status' => 400 ) );
		}

		foreach ( $blueprint['pages'] as $index => $page ) {
			if ( ! is_array( $page ) ) {
				return new WP_Error( 'BLUEPRINT_INVALID', sprintf( __( 'Blueprint pages[%d] must be an object.', 'pixelforge' ), $index ), array( 'status' => 400 ) );
			}
			if ( ! isset( $page['sections'] ) || ! is_array( $page['sections'] ) ) {
				return new WP_Error( 'BLUEPRINT_INVALID', sprintf( __( 'Blueprint pages[%d].sections must be an array.', 'pixelforge' ), $index ), array( 'status' => 400 ) );
			}
			foreach ( $page['sections'] as $s_index => $section ) {
				if ( ! is_array( $section ) ) {
					return new WP_Error( 'BLUEPRINT_INVALID', sprintf( __( 'Blueprint pages[%d].sections[%d] must be an object.', 'pixelforge' ), $index, $s_index ), array( 'status' => 400 ) );
				}
			}
		}

		if ( isset( $blueprint['assets'] ) && ! is_array( $blueprint['assets'] ) ) {
			return new WP_Error( 'BLUEPRINT_INVALID', __( 'Blueprint assets must be an array when present.', 'pixelforge' ), array( 'status' => 400 ) );
		}

		return true;
	}

	/**
	 * Strict http/https URL check (no javascript:, data:, file: or
	 * protocol-relative URLs are accepted as a source).
	 *
	 * @param string $url Candidate URL.
	 * @return bool
	 */
	public function is_valid_http_url( $url ) {
		if ( false === filter_var( $url, FILTER_VALIDATE_URL ) ) {
			return false;
		}
		$scheme = strtolower( (string) wp_parse_url( $url, PHP_URL_SCHEME ) );
		return in_array( $scheme, array( 'http', 'https' ), true );
	}

	/**
	 * Summary counts for a validated blueprint.
	 *
	 * @param array $blueprint Decoded, validated blueprint.
	 * @return array{pages:int,sections:int,assets:int}
	 */
	public function summarize( array $blueprint ) {
		$sections = 0;
		foreach ( $blueprint['pages'] as $page ) {
			if ( isset( $page['sections'] ) && is_array( $page['sections'] ) ) {
				$sections += count( $page['sections'] );
			}
		}
		return array(
			'pages'    => count( $blueprint['pages'] ),
			'sections' => $sections,
			'assets'   => isset( $blueprint['assets'] ) && is_array( $blueprint['assets'] ) ? count( $blueprint['assets'] ) : 0,
		);
	}
}
