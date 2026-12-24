using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Pos.Backend.Api.Core.DTOs;
using Pos.Backend.Api.Core.Models;

namespace Pos.Backend.Api.Core.Services;

public static class PrivacyNoticeTemplate
{
    public static readonly IReadOnlyDictionary<string, string> Bases = new Dictionary<string, string>
    {
        ["contract"] = "Medidas precontractuales o cumplimiento contractual",
        ["law"] = "Obligación legal",
        ["interest"] = "Interés legítimo documentado",
        ["consent"] = "Consentimiento específico obtenido por separado",
        ["order"] = "Orden judicial",
        ["public"] = "Misión de interés público o potestad pública atribuida por ley",
        ["vital"] = "Intereses vitales",
        ["source"] = "Datos de fuente accesible al público, conforme a la ley"
    };

    public static readonly IReadOnlyDictionary<string, string> Purposes = new Dictionary<string, string>
    {
        ["accounts"] = "Cuentas de usuario y acceso al servicio",
        ["security"] = "Seguridad y trazabilidad",
        ["sale"] = "Gestión de compras, entregas y servicio al cliente",
        ["invoice"] = "Facturación y documentación tributaria",
        ["other"] = "Finalidad particular descrita en la información complementaria"
    };

    public static PrivacyNoticePreview Render(PrivacyNoticeFields fields)
    {
        var name = Required(fields.ControllerName, 180);
        var contact = Required(fields.RightsContact, 300);
        if (fields.Purposes is null || fields.Purposes.Count is < 2 or > 12
            || fields.Purposes.Any(p => p is null || p.Audience is not ("users" or "buyers")
                || p.Purpose is null || !Purposes.ContainsKey(p.Purpose)
                || p.Basis is null || !Bases.ContainsKey(p.Basis))
            || !fields.Purposes.Any(p => p.Audience == "users") || !fields.Purposes.Any(p => p.Audience == "buyers")
            || fields.Purposes.GroupBy(p => (p.Audience, p.Purpose)).Any(g => g.Count() != 1))
            throw Invalid();

        string For(string audience, string title, PrivacyAudience input)
        {
            if (input is null) throw Invalid();
            var sb = new StringBuilder();
            sb.AppendLine(title).AppendLine().AppendLine($"Responsable del tratamiento: {name}")
                .AppendLine($"Canal para ejercer derechos y presentar consultas: {contact}").AppendLine()
                .AppendLine("Finalidades, bases y conservación:");
            foreach (var p in fields.Purposes.Where(p => p.Audience == audience))
            {
                var retention = Required(p.Retention, 500);
                var punctuation = ".?!…".Contains(retention[^1]) ? "" : ".";
                sb.AppendLine($"• {Purposes[p.Purpose]}: {Bases[p.Basis]}. Conservación: {retention}{punctuation}");
            }
            sb.AppendLine()
                .AppendLine($"Datos, origen y forma de obtención: {Required(input.Collection, 1000)}")
                .AppendLine($"Destinatarios o categorías: {Required(input.Recipients, 1000)}")
                .AppendLine($"Transferencias, países y garantías, si aplican: {Required(input.Transfers, 1000)}")
                .AppendLine()
                .AppendLine("Puedes dirigirte al responsable para ejercer tus derechos de acceso, rectificación, actualización, eliminación, oposición, suspensión y portabilidad, cuando correspondan, y presentar un reclamo ante la autoridad de protección de datos.")
                .AppendLine("Si el tratamiento se basa en consentimiento, puedes retirarlo por el canal indicado. Este aviso no solicita consentimiento.");
            if (!string.IsNullOrWhiteSpace(input.OtherInformation)
                || fields.Purposes.Any(p => p.Audience == audience && p.Purpose == "other"))
                sb.AppendLine().AppendLine($"Información complementaria: {Required(input.OtherInformation, 2200)}");
            return sb.ToString().Replace("\r\n", "\n", StringComparison.Ordinal).TrimEnd();
        }

        var users = For("users", "Aviso de privacidad para usuarios", fields.Users);
        var buyers = For("buyers", "Aviso de privacidad para compradores", fields.Buyers);
        return new(users, buyers, Hash(users, buyers));
    }

    public static string Hash(string users, string buyers) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(JsonSerializer.Serialize(new[] { users, buyers }))));

    private static string Required(string? text, int max)
    {
        var value = text?.Trim();
        if (string.IsNullOrEmpty(value) || value.Length > max || value.Contains('\0')) throw Invalid();
        return value;
    }

    private static PlatformException Invalid() => new("PRIVACY_NOTICE_FIELDS_INVALID");
}
