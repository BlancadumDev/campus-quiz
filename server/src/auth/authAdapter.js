import { config } from '../config.js';

/**
 * Capa de autenticación preparada para el futuro del campus.
 *
 * Hoy (authMode === 'open') permite jugar y crear tests sin login.
 * En el futuro se puede sustituir la validación del token por:
 * - SSO universitario (SAML / OIDC / Google Workspace / Microsoft Entra ID)
 * - LTI 1.3 para incrustar la app directamente dentro de Moodle/Canvas/Blackboard
 */
export function attachAuthContext(req, _res, next) {
  if (config.authMode === 'open') {
    req.user = {
      id: 'guest-host',
      name: 'Anfitrión',
      role: 'host',
      campusId: null,
    };
    return next();
  }

  // Punto de extensión para verificación de JWT / sesión SSO del campus.
  return next();
}
