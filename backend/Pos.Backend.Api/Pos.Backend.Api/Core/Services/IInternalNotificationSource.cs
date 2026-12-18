using Pos.Backend.Api.Core.DTOs;
using Pos.Backend.Api.Core.Models;

namespace Pos.Backend.Api.Core.Services;

public interface IInternalNotificationSource
{
    // Each source returns a bounded projection scoped to the authoritative session and namespaces its stable keys.
    Task<IReadOnlyList<InternalNotification>> GetAsync(OperationalContext actor);
}
