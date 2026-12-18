using Microsoft.EntityFrameworkCore;
using Pos.Backend.Api.Core.DTOs;
using Pos.Backend.Api.Infrastructure.Data;

namespace Pos.Backend.Api.Infrastructure.Services;

public static class UserListQuery
{
    public static async Task<PagedResultDto<UserListDto>> GetPageAsync(
        PosDbContext context, int companyId, int page, int pageSize,
        string? search, bool? isActive, int? roleId, bool canReadStructure, bool canReadFiscal)
    {
        page = Math.Max(page, 1);
        pageSize = Math.Clamp(pageSize, 1, 200);
        var query = context.Users.AsNoTracking().Where(user => user.CompanyId == companyId && user.ContractualIdentity == null);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLowerInvariant();
            query = query.Where(user => user.Username.ToLower().Contains(term)
                || user.Email.ToLower().Contains(term));
        }
        if (isActive.HasValue)
            query = query.Where(user => user.IsActive == isActive.Value);
        if (roleId.HasValue)
            query = query.Where(user => user.RoleId == roleId.Value && user.Role.CompanyId == companyId);

        var totalItems = await query.CountAsync();
        var offset = ((long)page - 1) * pageSize;
        IReadOnlyList<UserListDto> items = Array.Empty<UserListDto>();
        if (offset <= int.MaxValue)
        {
            var users = query.OrderBy(user => user.Username).ThenBy(user => user.Id)
                .Skip((int)offset).Take(pageSize);
            items = await (from user in users
                let showEstablishment = canReadStructure && user.Establishment != null
                    && user.Establishment.CompanyId == companyId
                let showPoint = showEstablishment && user.EmissionPoint.EstablishmentId == user.EstablishmentId
                select new UserListDto
                {
                    Id = user.Id,
                    Username = user.Username,
                    Email = user.Email,
                    IsActive = user.IsActive,
                    RoleId = user.RoleId,
                    RoleCode = user.Role.CompanyId == companyId ? user.Role.Code : "",
                    RoleName = user.Role.CompanyId == companyId ? user.Role.Name : "",
                    CompanyId = user.CompanyId,
                    EstablishmentId = user.EstablishmentId,
                    EmissionPointId = user.EmissionPointId,
                    CompanyName = canReadFiscal
                        ? (string.IsNullOrWhiteSpace(user.Company.TradeName) ? user.Company.Name : user.Company.TradeName)
                        : (canReadStructure ? user.Company.Name : null),
                    CompanyRuc = canReadFiscal ? user.Company.Ruc : null,
                    EstablishmentCode = showEstablishment ? user.Establishment!.Code : null,
                    EstablishmentName = showEstablishment ? user.Establishment!.Name : null,
                    EmissionPointCode = showPoint ? user.EmissionPoint.Code : null,
                    EmissionPointName = showPoint ? user.EmissionPoint.Name : null
                }).ToListAsync();
        }
        return new PagedResultDto<UserListDto>
        {
            Items = items, Page = page, PageSize = pageSize, TotalItems = totalItems,
            TotalPages = (int)Math.Ceiling(totalItems / (double)pageSize)
        };
    }
}
