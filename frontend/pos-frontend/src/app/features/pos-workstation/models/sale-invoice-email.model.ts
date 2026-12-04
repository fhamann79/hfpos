import { DocumentTagSeverity } from './sale-document.model';

export interface SendSaleInvoiceEmailRequest {
  requestId?: string;
  confirmResend?: boolean;
  toEmail: string;
  ccEmail?: string | null;
  subject?: string | null;
  message?: string | null;
}

export type InvoiceEmailAction = 'draft' | 'retry' | 'confirm' | 'blocked' | 'new';

export function invoiceEmailActionAfterError(code: string): InvoiceEmailAction {
  switch (code) {
    case 'SALE_INVOICE_EMAIL_CONFIRM_RESEND': return 'confirm';
    case 'SALE_INVOICE_EMAIL_UNCERTAIN':
    case 'SALE_INVOICE_EMAIL_REQUEST_MISMATCH': return 'blocked';
    case 'SALE_INVOICE_EMAIL_SEND_FAILED':
    case 'COMPANY_EMAIL_INVALID_ADDRESS':
    case 'SALE_INVOICE_EMAIL_OPERATION_FAILED': return 'new';
    default: return 'retry';
  }
}

export function invoiceEmailSubmitLabel(action: InvoiceEmailAction): string {
  switch (action) {
    case 'confirm': return 'Confirmar reenvío';
    case 'retry': return 'Reintentar mismo envío';
    default: return 'Enviar email';
  }
}

export interface SendSaleInvoiceEmailResult {
  success: boolean;
  message: string;
  sentAt: string;
  toEmail: string;
  ccEmail: string | null;
  documentNumber: string | null;
  authorizationNumber: string | null;
}

export interface SendCreditNoteEmailRequest {
  toEmail: string;
  ccEmail?: string | null;
  subject?: string | null;
  message?: string | null;
}

export interface SendCreditNoteEmailResult {
  success: boolean;
  message: string;
  sentAt: string;
  toEmail: string;
  ccEmail: string | null;
  documentNumber: string | null;
  authorizationNumber: string | null;
}

export interface SaleInvoiceEmailDelivery {
  id: number;
  saleId: number | null;
  creditNoteId: number | null;
  toEmail: string;
  ccEmail: string | null;
  subject: string;
  status: string;
  sentAt: string | null;
  createdAt: string;
  createdByUserId: number | null;
  isAutomatic?: boolean;
  documentNumberSnapshot: string | null;
  authorizationNumberSnapshot: string | null;
  errorCode: string | null;
  errorMessage: string | null;
}

export function saleInvoiceEmailDeliveryStatusLabel(status: string | null | undefined, invoice = true): string {
  switch (normalizeDeliveryStatus(status)) {
    case 'SUCCEEDED':
      return invoice ? 'Aceptado por SMTP' : 'Enviado';
    case 'FAILED':
      return 'Fallido';
    case 'QUEUED':
      return 'En cola';
    case 'SENDING':
      return 'En curso';
    case 'UNCERTAIN':
      return 'Incierto';
    case 'SKIPPED':
      return 'Omitido';
    default:
      return status?.trim() || 'Desconocido';
  }
}

export function saleInvoiceEmailDeliveryStatusSeverity(status: string | null | undefined): DocumentTagSeverity {
  switch (normalizeDeliveryStatus(status)) {
    case 'SUCCEEDED':
      return 'success';
    case 'FAILED':
      return 'danger';
    case 'UNCERTAIN':
      return 'warn';
    default:
      return 'secondary';
  }
}

export function invoiceEmailIssueLabel(code: string | null | undefined): string | undefined {
  switch (code) {
    case 'SALE_INVOICE_EMAIL_RECIPIENT_UNAVAILABLE':
      return 'La factura no tiene un correo de cliente válido en su registro.';
    case 'SALE_INVOICE_EMAIL_SENDER_UNAVAILABLE':
      return 'Revisa la configuración de correo y la prueba SMTP.';
    case 'SALE_INVOICE_EMAIL_POLICY_REVOKED':
      return 'La activación vigente ya no permite este envío.';
    case 'SALE_INVOICE_EMAIL_IDENTITY_CHANGED':
      return 'El documento o su contexto ya no coincide con el registro original.';
    case 'SALE_INVOICE_EMAIL_MANUAL_HANDLED':
      return 'Omitido por un intento manual. No confirma entrega al correo original.';
    case 'SALE_INVOICE_EMAIL_RETRY_SCHEDULED':
      return 'SMTP no aceptó el correo. Hay un reintento programado.';
    case 'SALE_INVOICE_EMAIL_SMTP_REJECTED':
    case 'SALE_INVOICE_EMAIL_SEND_FAILED':
      return 'SMTP no aceptó el correo. Revisa el remitente, el destinatario y la cuota.';
    case 'SALE_INVOICE_EMAIL_ATTEMPTS_EXHAUSTED':
      return 'Se agotaron los reintentos. Revisa la cuota y el servicio SMTP.';
    case 'SALE_INVOICE_EMAIL_UNCERTAIN':
      return 'No se pudo confirmar la aceptación. Verifica con el proveedor; el reenvío está bloqueado.';
    case 'SALE_INVOICE_EMAIL_BUSY':
      return 'Hay un envío en curso. Consulta el historial antes de volver a intentar.';
    case 'SALE_INVOICE_EMAIL_CONFIRM_RESEND':
      return 'SMTP ya aceptó un envío de esta factura. Confirma para reenviar.';
    case 'SALE_INVOICE_EMAIL_REQUEST_MISMATCH':
      return 'La solicitud original tiene otros datos. Consulta el historial; no se realizó un nuevo envío.';
    case 'SRI_AUTHORIZED_XML_NOT_AVAILABLE':
      return 'El XML autorizado no está disponible o no coincide con la factura.';
    case 'SRI_RIDE_PDF_NOT_AVAILABLE':
      return 'No se pudo generar el RIDE desde la factura autorizada.';
    default:
      return undefined;
  }
}

export function saleInvoiceEmailDeliveryDetail(delivery: SaleInvoiceEmailDelivery): string {
  return delivery.creditNoteId == null
    ? invoiceEmailIssueLabel(delivery.errorCode) ?? (delivery.errorCode ? 'No se pudo completar el envío.' : '-')
    : delivery.errorMessage || delivery.errorCode || '-';
}

function normalizeDeliveryStatus(status: string | null | undefined): string {
  return status?.trim().toUpperCase() ?? '';
}
