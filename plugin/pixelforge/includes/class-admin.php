<?php
/**
 * PixelForge admin settings page (Settings > PixelForge).
 *
 * Lets an administrator:
 *  - generate or regenerate the pairing token (only its SHA-256 hash is
 *    stored; the full token is shown exactly once, right after generation),
 *  - revoke the pairing token,
 *  - choose the default page template for built pages,
 *  - see the REST base URL and the Phase 0 endpoints.
 *
 * @package PixelForge
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class PixelForge_Admin {

	const PAGE_SLUG = 'pixelforge-settings';

	public function __construct() {
		add_action( 'admin_menu', array( $this, 'add_settings_page' ) );
		add_action( 'admin_init', array( $this, 'register_settings' ) );
		add_action( 'admin_post_pixelforge_token_action', array( $this, 'handle_token_action' ) );
	}

	/**
	 * Add the page under the Settings menu.
	 */
	public function add_settings_page() {
		add_options_page(
			__( 'PixelForge Settings', 'pixelforge' ),
			__( 'PixelForge', 'pixelforge' ),
			'manage_options',
			self::PAGE_SLUG,
			array( $this, 'render_settings_page' )
		);
	}

	/**
	 * Register the template setting with a strict sanitize callback.
	 */
	public function register_settings() {
		register_setting(
			'pixelforge_settings',
			PIXELFORGE_OPTION_TEMPLATE,
			array(
				'type'              => 'string',
				'default'           => PIXELFORGE_TEMPLATE_FULL_WIDTH,
				'sanitize_callback' => array( $this, 'sanitize_template' ),
			)
		);
	}

	/**
	 * Only the two Elementor page templates are allowed.
	 *
	 * @param mixed $value Submitted value.
	 * @return string
	 */
	public function sanitize_template( $value ) {
		$value = is_string( $value ) ? $value : '';
		if ( ! in_array( $value, pixelforge_allowed_page_templates(), true ) ) {
			return PIXELFORGE_TEMPLATE_FULL_WIDTH;
		}
		return $value;
	}

	/**
	 * Handle generate / regenerate / revoke token form submissions.
	 * The full token is never stored; it travels to the settings page in a
	 * short-lived, per-user transient and is deleted as soon as it is shown.
	 */
	public function handle_token_action() {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html__( 'You do not have permission to do this.', 'pixelforge' ) );
		}
		check_admin_referer( 'pixelforge_token_action' );

		$action = isset( $_POST['pf_token_action'] ) ? sanitize_key( wp_unslash( $_POST['pf_token_action'] ) ) : '';

		if ( 'generate' === $action ) {
			try {
				$token = bin2hex( random_bytes( 32 ) );
			} catch ( Exception $e ) {
				$token = wp_generate_password( 64, false, false );
			}
			update_option( PIXELFORGE_OPTION_TOKEN_HASH, hash( 'sha256', $token ), false );
			set_transient( 'pf_token_once_' . get_current_user_id(), $token, 5 * MINUTE_IN_SECONDS );
			$redirect = add_query_arg( 'pf_token', 'generated', $this->settings_url() );
		} elseif ( 'revoke' === $action ) {
			delete_option( PIXELFORGE_OPTION_TOKEN_HASH );
			delete_transient( 'pf_token_once_' . get_current_user_id() );
			$redirect = add_query_arg( 'pf_token', 'revoked', $this->settings_url() );
		} else {
			$redirect = $this->settings_url();
		}

		wp_safe_redirect( $redirect );
		exit;
	}

	/**
	 * URL of the settings page.
	 *
	 * @return string
	 */
	private function settings_url() {
		return admin_url( 'options-general.php?page=' . self::PAGE_SLUG );
	}

	/**
	 * Render the settings page.
	 */
	public function render_settings_page() {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html__( 'You do not have permission to view this page.', 'pixelforge' ) );
		}

		$has_token   = (bool) get_option( PIXELFORGE_OPTION_TOKEN_HASH, '' );
		$rest_base   = rest_url( PixelForge_REST::NAMESPACE . '/' );
		$template    = pixelforge_default_page_template();
		$fresh_token = get_transient( 'pf_token_once_' . get_current_user_id() );
		if ( is_string( $fresh_token ) && '' !== $fresh_token ) {
			delete_transient( 'pf_token_once_' . get_current_user_id() );
		} else {
			$fresh_token = '';
		}
		?>
		<div class="wrap">
			<h1><?php esc_html_e( 'PixelForge Settings', 'pixelforge' ); ?></h1>
			<p><?php esc_html_e( 'PixelForge rebuilds a captured website as an editable Elementor page, using native containers and native widgets only. Version', 'pixelforge' ); ?> <?php echo esc_html( PIXELFORGE_VERSION ); ?>.</p>

			<?php if ( '' !== $fresh_token ) : ?>
				<div class="notice notice-success">
					<p><strong><?php esc_html_e( 'New pairing token generated. Copy it now, it will not be shown again:', 'pixelforge' ); ?></strong></p>
					<p><input type="text" class="large-text code" readonly value="<?php echo esc_attr( $fresh_token ); ?>" onclick="this.select();" /></p>
				</div>
			<?php endif; ?>

			<h2><?php esc_html_e( 'Pairing token', 'pixelforge' ); ?></h2>
			<p>
				<?php
				if ( $has_token ) {
					esc_html_e( 'A pairing token is configured. The PixelForge Chrome extension must send it in the X-PixelForge-Token header. Only a hash of the token is stored on this site.', 'pixelforge' );
				} else {
					esc_html_e( 'No pairing token is configured yet. Generate one before the extension can connect.', 'pixelforge' );
				}
				?>
			</p>
			<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
				<?php wp_nonce_field( 'pixelforge_token_action' ); ?>
				<input type="hidden" name="action" value="pixelforge_token_action" />
				<button type="submit" name="pf_token_action" value="generate" class="button button-primary">
					<?php echo $has_token ? esc_html__( 'Regenerate token', 'pixelforge' ) : esc_html__( 'Generate token', 'pixelforge' ); ?>
				</button>
				<?php if ( $has_token ) : ?>
					<button type="submit" name="pf_token_action" value="revoke" class="button" onclick="return confirm('<?php echo esc_js( __( 'Revoke the pairing token? The extension will no longer be able to connect.', 'pixelforge' ) ); ?>');">
						<?php esc_html_e( 'Revoke token', 'pixelforge' ); ?>
					</button>
				<?php endif; ?>
			</form>

			<h2><?php esc_html_e( 'Default page template', 'pixelforge' ); ?></h2>
			<form method="post" action="options.php">
				<?php settings_fields( 'pixelforge_settings' ); ?>
				<table class="form-table" role="presentation">
					<tr>
						<th scope="row"><label for="pf-default-template"><?php esc_html_e( 'Template for built pages', 'pixelforge' ); ?></label></th>
						<td>
							<select id="pf-default-template" name="<?php echo esc_attr( PIXELFORGE_OPTION_TEMPLATE ); ?>">
								<option value="<?php echo esc_attr( PIXELFORGE_TEMPLATE_FULL_WIDTH ); ?>" <?php selected( $template, PIXELFORGE_TEMPLATE_FULL_WIDTH ); ?>>
									<?php esc_html_e( 'Elementor Full Width (header and footer stay)', 'pixelforge' ); ?>
								</option>
								<option value="<?php echo esc_attr( PIXELFORGE_TEMPLATE_CANVAS ); ?>" <?php selected( $template, PIXELFORGE_TEMPLATE_CANVAS ); ?>>
									<?php esc_html_e( 'Elementor Canvas (no header or footer)', 'pixelforge' ); ?>
								</option>
							</select>
							<p class="description"><?php esc_html_e( 'Stored as the _wp_page_template value on every page PixelForge builds.', 'pixelforge' ); ?></p>
						</td>
					</tr>
				</table>
				<?php submit_button(); ?>
			</form>

			<h2><?php esc_html_e( 'REST API', 'pixelforge' ); ?></h2>
			<p><?php esc_html_e( 'Base URL:', 'pixelforge' ); ?> <code><?php echo esc_html( $rest_base ); ?></code></p>
			<table class="widefat striped" style="max-width: 720px;">
				<thead>
					<tr>
						<th><?php esc_html_e( 'Endpoint', 'pixelforge' ); ?></th>
						<th><?php esc_html_e( 'Purpose', 'pixelforge' ); ?></th>
					</tr>
				</thead>
				<tbody>
					<tr><td><code>GET capabilities</code></td><td><?php esc_html_e( 'WordPress and Elementor versions, Flexbox Containers status, WooCommerce status, registered widget list.', 'pixelforge' ); ?></td></tr>
					<tr><td><code>POST blueprint</code></td><td><?php esc_html_e( 'Validate and store a Design Blueprint (schema 1.0, max 5 MB).', 'pixelforge' ); ?></td></tr>
					<tr><td><code>POST build</code></td><td><?php esc_html_e( 'Build one draft Elementor page from a stored blueprint.', 'pixelforge' ); ?></td></tr>
					<tr><td><code>GET jobs/{id}</code></td><td><?php esc_html_e( 'Build log for a built page or a blueprint.', 'pixelforge' ); ?></td></tr>
				</tbody>
			</table>
			<p class="description"><?php esc_html_e( 'Every request must carry the pairing token in the X-PixelForge-Token header. Logged-in administrators may call the endpoints without the token.', 'pixelforge' ); ?></p>

			<h2><?php esc_html_e( 'Site status', 'pixelforge' ); ?></h2>
			<ul>
				<li><?php esc_html_e( 'Elementor:', 'pixelforge' ); ?> <?php echo pixelforge_elementor_active() ? esc_html__( 'active', 'pixelforge' ) : esc_html__( 'not active', 'pixelforge' ); ?></li>
				<li><?php esc_html_e( 'Elementor Pro:', 'pixelforge' ); ?> <?php echo pixelforge_elementor_pro_active() ? esc_html__( 'active', 'pixelforge' ) : esc_html__( 'not active (forms will be skipped and logged)', 'pixelforge' ); ?></li>
			</ul>
		</div>
		<?php
	}
}
