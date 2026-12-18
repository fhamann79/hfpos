import { HttpErrorResponse } from '@angular/common/http';

export function privacyError(error: unknown): string {
  const messages: Record<string, string> = {
    PRIVACY_ENROLLMENT_CREDENTIALS: 'No se pudo verificar el acceso de matriculación.',
    PRIVACY_CUSTODY_VERIFICATION_REQUIRED: 'La contraseña propia y su custodia deben estar verificadas.',
    PRIVACY_HANDOFF_ALREADY_COMPLETED: 'La entrega ya fue completada para esta cuenta.',
    PRIVACY_HANDOFF_REQUIRED: 'El representante aún debe establecer su contraseña propia.',
    PRIVACY_REISSUE_FIRST_ACTIVATION_ONLY: 'La reemisión solo está disponible antes de la primera activación.',
    PRIVACY_REISSUE_VERIFICATION_REQUIRED: 'Verifica la identidad y facultad antes de reemitir la contraseña.',
    PRIVACY_REISSUE_PASSWORD_REUSED: 'Elige una contraseña provisional distinta de la vigente.',
    PRIVACY_LEGAL_RELEASE_UNAVAILABLE: 'Aún no hay documentos vigentes para revisar.',
    PRIVACY_FIRST_ACTIVATION_REQUIREMENTS: 'Faltan requisitos de privacidad para la primera activación.',
    PRIVACY_REVIEW_STALE: 'Cambió la versión o la representación. Vuelve a revisar.',
    PRIVACY_DRAFT_STALE: 'Hay otro borrador vigente. Recarga antes de publicar.',
    PRIVACY_PREVIEW_STALE: 'El borrador no coincide con la vista previa confirmada.',
    PRIVACY_NOTICE_FIELDS_INVALID: 'Completa los campos y selecciona una base y conservación por finalidad.',
    PRIVACY_OWN_OPERATION_NOT_VERIFIED: 'No se verificó que se trate de la misma persona natural operadora.',
    PRIVACY_DOCUMENT_NOT_FOUND: 'El aviso no está disponible.',
    PASSWORD_POLICY_INVALID: 'Elige una contraseña nueva y válida de al menos 12 caracteres.',
  };
  const code = error instanceof HttpErrorResponse && typeof error.error?.error === 'string' ? error.error.error : '';
  return messages[code] ?? 'No se pudo completar la operación. Revisa los datos e inténtalo de nuevo.';
}
