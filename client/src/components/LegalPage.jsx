import React from 'react';
import { ShieldCheck, FileText, ArrowLeft } from 'lucide-react';

const LAST_UPDATED = '28 de diciembre de 2026';

export default function LegalPage({ type, onBack }) {
  const isPrivacy = type === 'privacy';

  return (
    <div className="container-narrow" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onBack}>
          <ArrowLeft size={15} /> Volver al inicio
        </button>
      </div>

      <article className="card" style={{ padding: '28px 26px', lineHeight: 1.65, color: '#334155' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
          <div className="feature-icon" style={{ margin: 0 }}>
            {isPrivacy ? <ShieldCheck size={20} /> : <FileText size={20} />}
          </div>
          <h1 style={{ fontSize: 'clamp(22px, 3.5vw, 30px)', color: '#0f172a' }}>
            {isPrivacy ? 'Política de Privacidad' : 'Condiciones del Servicio'}
          </h1>
        </div>
        <p style={{ margin: '0 0 20px', fontSize: 13, color: '#64748b' }}>
          CampusQuiz · Última actualización: {LAST_UPDATED}
        </p>

        {isPrivacy ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, fontSize: 14.5 }}>
            <section>
              <h2 style={{ fontSize: 17, color: '#0f172a', marginBottom: 6 }}>1. Responsable</h2>
              <p style={{ margin: 0 }}>
                Esta política describe cómo la aplicación web <strong>CampusQuiz</strong> (accesible
                en <code>https://quiz.82.70.94.32.sslip.io</code>) recoge y utiliza los datos de
                sus usuarios.
              </p>
            </section>

            <section>
              <h2 style={{ fontSize: 17, color: '#0f172a', marginBottom: 6 }}>
                2. Qué datos recopilamos
              </h2>
              <ul style={{ margin: '6px 0 0', paddingLeft: 20 }}>
                <li>
                  <strong>Datos de cuenta:</strong> nombre, dirección de email y contraseña cifrada
                  con <code>scrypt</code> (nunca en texto plano).
                </li>
                <li>
                  <strong>Si inicias sesión con Google (OAuth 2.0):</strong> únicamente solicitamos
                  los permisos básicos (<code>openid</code>, <code>email</code> y{' '}
                  <code>profile</code>): identificador único de Google, nombre y correo verificado.
                  No accedemos a tu Drive, Gmail, contactos ni calendario.
                </li>
                <li>
                  <strong>Contenido y actividad:</strong> asignaturas, tests y preguntas que creas o
                  importas, tu lista de amigos, tu puntuación acumulada y el número de partidas
                  jugadas.
                </li>
              </ul>
            </section>

            <section>
              <h2 style={{ fontSize: 17, color: '#0f172a', marginBottom: 6 }}>
                3. Para qué usamos los datos
              </h2>
              <p style={{ margin: 0 }}>
                Usamos tus datos exclusivamente para autenticar tu cuenta, guardar tus tests y
                asignaturas, sincronizar partidas en tiempo real, gestionar solicitudes de amistad y
                mostrar tu ranking de puntuación entre amigos.{' '}
                <strong>No vendemos, alquilamos ni cedemos tus datos a terceros</strong> con fines
                comerciales ni publicitarios.
              </p>
            </section>

            <section>
              <h2 style={{ fontSize: 17, color: '#0f172a', marginBottom: 6 }}>
                4. Cookies y almacenamiento local
              </h2>
              <p style={{ margin: 0 }}>
                Utilizamos únicamente almacenamiento técnico imprescindible: la cookie de sesión{' '}
                <code>cq_session</code> (<code>HttpOnly</code>, <code>SameSite=Lax</code>,{' '}
                <code>Secure</code>), una cookie temporal de verificación durante el login con
                Google, <code>localStorage</code> para recordar si silenciaste el sonido y{' '}
                <code>sessionStorage</code> para reconectarte a una partida en curso. No usamos
                cookies de publicidad ni seguimiento.
              </p>
            </section>

            <section>
              <h2 style={{ fontSize: 17, color: '#0f172a', marginBottom: 6 }}>
                5. Seguridad y conservación
              </h2>
              <p style={{ margin: 0 }}>
                La comunicación se realiza siempre bajo HTTPS. Tus datos se conservan mientras
                mantengas tu cuenta activa en la plataforma.
              </p>
            </section>

            <section>
              <h2 style={{ fontSize: 17, color: '#0f172a', marginBottom: 6 }}>
                6. Tus derechos y contacto
              </h2>
              <p style={{ margin: 0 }}>
                Puedes solicitar el acceso, la rectificación o la eliminación de tu cuenta y tus
                datos contactando con la administración del proyecto a través de su repositorio en{' '}
                <a
                  href="https://github.com/BlancadumDev/campus-quiz"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: '#4f46e5', fontWeight: 600 }}
                >
                  github.com/BlancadumDev/campus-quiz
                </a>{' '}
                o por correo a <strong>blancadum@gmail.com</strong>.
              </p>
            </section>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, fontSize: 14.5 }}>
            <section>
              <h2 style={{ fontSize: 17, color: '#0f172a', marginBottom: 6 }}>
                1. Aceptación y uso
              </h2>
              <p style={{ margin: 0 }}>
                Al registrarte o utilizar <strong>CampusQuiz</strong> aceptas estas condiciones. La
                plataforma está pensada para fines educativos, de estudio y entretenimiento en
                grupo.
              </p>
            </section>

            <section>
              <h2 style={{ fontSize: 17, color: '#0f172a', marginBottom: 6 }}>
                2. Cuenta y seguridad
              </h2>
              <p style={{ margin: 0 }}>
                Eres responsable de mantener segura tu contraseña y tu API Token personal. No debes
                suplantar la identidad de otras personas ni compartir tu token privado en repositorios
                públicos.
              </p>
            </section>

            <section>
              <h2 style={{ fontSize: 17, color: '#0f172a', marginBottom: 6 }}>
                3. Contenido creado por los usuarios
              </h2>
              <p style={{ margin: 0 }}>
                Conservas la titularidad de los tests y preguntas que creas o importas. Te
                comprometes a no subir contenido ilegal, ofensivo, malicioso ni que vulnere derechos
                de terceros.
              </p>
            </section>

            <section>
              <h2 style={{ fontSize: 17, color: '#0f172a', marginBottom: 6 }}>
                4. Uso aceptable
              </h2>
              <p style={{ margin: 0 }}>
                Queda prohibido intentar eludir los controles de acceso, saturar el servidor con
                peticiones automatizadas abusivas o interferir en las partidas de otros usuarios.
              </p>
            </section>

            <section>
              <h2 style={{ fontSize: 17, color: '#0f172a', marginBottom: 6 }}>
                5. Disponibilidad y exención de responsabilidad
              </h2>
              <p style={{ margin: 0 }}>
                CampusQuiz se ofrece <em>«tal cual»</em> como proyecto educativo sin garantía de
                disponibilidad ininterrumpida. Se recomienda conservar copia de los tests
                importantes (por ejemplo, en formato JSON).
              </p>
            </section>

            <section>
              <h2 style={{ fontSize: 17, color: '#0f172a', marginBottom: 6 }}>
                6. Cambios en estas condiciones
              </h2>
              <p style={{ margin: 0 }}>
                Estas condiciones pueden actualizarse ocasionalmente para reflejar mejoras o cambios
                en el servicio. El uso continuado de la aplicación implica la aceptación de la
                versión vigente. Para cualquier duda o solicitud, escribe a{' '}
                <strong>blancadum@gmail.com</strong>.
              </p>
            </section>
          </div>
        )}
      </article>
    </div>
  );
}
