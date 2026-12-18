namespace Pos.Backend.Api.Core.DTOs;

public sealed record InternalNotification(string Key, string Category, string Title, string Destination,
    DateTime? DueAt = null, bool Resolved = false, bool Read = false);
public sealed record InternalNotificationPage(IReadOnlyList<InternalNotification> Items, int Unread, bool HasMore);
