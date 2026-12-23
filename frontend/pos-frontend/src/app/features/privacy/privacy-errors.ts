import { HttpErrorResponse } from '@angular/common/http';

export function privacyErrorCode(error: unknown): string {
  return error instanceof HttpErrorResponse && typeof error.error?.error === 'string' ? error.error.error : '';
}

export function privacyError(error: unknown): string {
  const messages: Record<string, string> = {
    PRIVACY_ENROLLMENT_CREDENTIALS: 'No se pudo verificar el acceso de matriculación. Revisa el usuario, la contraseña y el paso elegido. Si persiste, contacta a Plataforma.',
    PRIVACY_CUSTODY_VERIFICATION_REQUIRED: 'Primero establece tu propia contraseña. Si ya lo hiciste, Plataforma debe confirmar la entrega antes de habilitar la revisión.',
    PRIVACY_HANDOFF_ALREADY_COMPLETED: 'Esta cuenta ya tiene contraseña personal. Si solo administras el negocio, espera la activación. Si eres representante, elige la opción para revisar documentos.',
    PRIVACY_HANDOFF_REQUIRED: 'El representante aún debe establecer su contraseña propia.',
    PRIVACY_REISSUE_FIRST_ACTIVATION_ONLY: 'La reemisión solo está disponible antes de la primera activación.',
    PRIVACY_REISSUE_VERIFICATION_REQUIRED: 'Verifica la identidad y facultad antes de reemitir la contraseña.',
    PRIVACY_REISSUE_REPRESENTATIVE_REQUIRED: 'El administrador es también representante. Reemite su acceso desde la sección del representante.',
    PRIVACY_REISSUE_PASSWORD_REUSED: 'Elige una contraseña provisional distinta de la vigente.',
    PRIVACY_LEGAL_RELEASE_UNAVAILABLE: 'Aún no hay documentos vigentes para revisar.',
    PRIVACY_FIRST_ACTIVATION_REQUIREMENTS: 'No se puede activar todavía. Revisa en Matrícula y privacidad la representación, la entrega y las confirmaciones de la versión vigente.',
    PRIVACY_INITIAL_ADMIN_PASSWORD_REQUIRED: 'Antes de activar, el administrador inicial debe establecer su propia contraseña en Matriculación contractual.',
    PRIVACY_REPRESENTATION_VERIFICATION_REQUIRED: 'Confirma la identidad y la facultad del representante y registra la referencia del respaldo.',
    PRIVACY_REPRESENTATIVE_NOT_ELIGIBLE: 'Selecciona una cuenta vigente de esta empresa o registra una cuenta exclusivamente contractual.',
    PRIVACY_CONTRACTUAL_IDENTITY_EXISTS: 'El usuario o correo del representante ya está registrado. Selecciona su cuenta si pertenece a esta empresa.',
    PRIVACY_SEPARATE_IDENTITY_REQUIRED: 'Usa un usuario, correo y contraseña provisional distintos para el representante.',
    PRIVACY_CONTRACTUAL_ACCOUNT_INVALID: 'No se pudo crear la cuenta contractual. Revisa su usuario, correo y contraseña provisional.',
    PRIVACY_LEGAL_APPROVAL_REQUIRED: 'La publicación requiere la referencia y confirmación de aprobación jurídica.',
    PRIVACY_VERSION_ALREADY_EXISTS: 'La versión ya se publicó y no se puede modificar. Usa una nueva versión.',
    PRIVACY_REVIEW_STALE: 'Cambió la versión o la representación. Vuelve a revisar.',
    PRIVACY_DRAFT_STALE: 'Hay otro borrador vigente. Recarga antes de publicar.',
    PRIVACY_PREVIEW_STALE: 'El borrador no coincide con la vista previa confirmada.',
    PRIVACY_NOTICE_FIELDS_INVALID: 'Completa los campos y selecciona una base y conservación por finalidad.',
    PRIVACY_OWN_OPERATION_NOT_VERIFIED: 'No se verificó que se trate de la misma persona natural operadora.',
    PRIVACY_DOCUMENT_NOT_FOUND: 'El aviso no está disponible.',
    PASSWORD_POLICY_INVALID: 'Elige una contraseña nueva y válida de al menos 12 caracteres.',
  };
  return messages[privacyErrorCode(error)] ?? 'No se pudo completar la operación. Revisa los datos e inténtalo de nuevo.';
}
