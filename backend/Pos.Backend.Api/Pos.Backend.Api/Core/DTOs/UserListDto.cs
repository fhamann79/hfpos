namespace Pos.Backend.Api.Core.DTOs;

public class UserListDto
{
    public int Id { get; set; }
    public string Username { get; set; }
    public string Email { get; set; }
    public bool IsActive { get; set; }
    public int RoleId { get; set; }
    public string RoleCode { get; set; }
    public string RoleName { get; set; }
    public int CompanyId { get; set; }
    public int? EstablishmentId { get; set; }
    public int EmissionPointId { get; set; }
    public string? CompanyName { get; set; }
    public string? CompanyRuc { get; set; }
    public string? EstablishmentCode { get; set; }
    public string? EstablishmentName { get; set; }
    public string? EmissionPointCode { get; set; }
    public string? EmissionPointName { get; set; }
}
