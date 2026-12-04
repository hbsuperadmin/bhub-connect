const adminBellItems = useMemo<BellNotificationItem[]>(() => {
    const items: BellNotificationItem[] = [];

    appointments.forEach((item) => {
      const roomLabel = `${item.project_name || 'โครงการ'} (${item.room_no || '-'})`;
      const agReply = extractAgUpdateFromNotes(item.notes);
      const hasAdmin = Boolean(getAssignedAdminName(item));
      const hasField = Boolean(item.field_officer && item.field_officer.trim());

      const resetToAllOverview = () => {
        setStatusFilter('ALL');
        setDateFilter('');
        setSearchQuery('');
      };

      if (agReply && item.status !== 'ยกเลิก') {
        items.push({
          id: `ag-reply:${item.id}:${agReply}`,
          title: `✅ ${roomLabel} — AG แจ้งอัปเดตแล้ว`,
          subtitle: `${agReply} • AG: ${item.agent_name || '-'}`,
          badgeText: 'ตอบกลับ',
          onSelect: resetToAllOverview,
        });
      } else if (item.status === 'ยกเลิก') {
        items.push({
          id: `cancelled:${item.id}:${item.date}`,
          title: `❌ ${roomLabel} — ยกเลิกเคส`,
          subtitle: `นัดเดิม ${formatDisplayDate(item.date)} • AG: ${item.agent_name || '-'}`,
          badgeText: 'ยกเลิก',
          onSelect: resetToAllOverview,
        });
      } else if (!hasAdmin || !hasField) {
        items.push({
          id: `unassigned:${item.id}:${hasAdmin ? 'admin' : 'noAdmin'}:${hasField ? 'fo' : 'noFo'}`,
          title: `⏳ ${roomLabel} — รอรับงาน`,
          subtitle: `${!hasAdmin ? 'รอธุรการรับงาน' : ''}${!hasAdmin && !hasField ? ' • ' : ''}${
            !hasField ? 'รอภาคสนามรับงาน' : ''
          } • นัด ${formatDisplayDate(item.date)}`,
          badgeText: 'ใหม่',
          onSelect: resetToAllOverview,
        });
      }
    });

    return items;
  }, [appointments, queueTasks, adminStaff, officers]);
