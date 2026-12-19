using Pos.Backend.Api.Core.Entities;
using Pos.Backend.Api.Core.Security;

namespace Pos.Backend.Api.Infrastructure.Data;

internal static class OperationalRoles
{
    internal static IQueryable<Role> ForCompany(PosDbContext db, int companyId) => db.Roles.Where(r =>
        r.CompanyId == companyId && (r.Code != AppRoles.Contractual || !db.Users.Any(u =>
            u.CompanyId == companyId && u.RoleId == r.Id && u.ContractualIdentity != null)));
}
