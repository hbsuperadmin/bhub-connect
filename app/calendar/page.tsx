function getMeetingContacts(
  item: Appointment,
  unitsLookup: BHubUnitContactLookup[] = []
): MeetingContactItem[] {
  const notes = String(item.notes || '');
  const partyLabel = extractNoteTag(notes, ['พบ', 'ภาคสนามพบ', 'วันนัดพบ', 'วันทำสัญญาพบ']);

  if (/ตรวจเอง/i.test(partyLabel)) {
    return [];
  }

  // 1. เช็กเงื่อนไขจาก "พบใครบ้าง" (Lessee / Lessor) เป็นหลัก ไม่ให้ไปปนกับคำในหมายเหตุอื่น
  const partyCheckText = partyLabel || `${item.tenant_name || ''} ${item.owner_name || ''}`;
  const isTenantOnly = /ผู้เช่าคนเดียว/i.test(partyCheckText);
  const hasTenantCondition = /ผู้เช่า/i.test(partyCheckText);
  const hasOwnerCondition = !isTenantOnly && /เจ้าของ|ตัวแทนเจ้าของ/i.test(partyCheckText);

  // 2. ค้นหาข้อมูลห้องใน bhub_units (เทียบเลขห้อง + ชื่อโครงการแบบยืดหยุ่น)
  const normProj = normalizeProjectName(item.project_name).replace(/[@\-_.()]/g, ' ').trim();
  const normRoom = String(item.room_no || '').trim().toLowerCase();
  const matchedUnit = unitsLookup.find((u) => {
    const uRoom = String(u.room_no || '').trim().toLowerCase();
    if (!uRoom || uRoom !== normRoom) return false;
    if (!normProj) return true;
    const uProj = normalizeProjectName(u.project_name).replace(/[@\-_.()]/g, ' ').trim();
    return uProj === normProj || uProj.includes(normProj) || normProj.includes(uProj);
  });

  const tenantPhones: string[] = [];
  const ownerPhones: string[] = [];

  const pushUnique = (target: string[], rawPhone?: string | null) => {
    if (!rawPhone) return;
    const cleaned = String(rawPhone).trim();
    if (cleaned && !target.includes(cleaned)) {
      target.push(cleaned);
    }
  };

  pushUnique(tenantPhones, item.tenant_phone);
  pushUnique(ownerPhones, item.owner_phone);

  // กวาดเบอร์ผู้เช่าจาก notes (รองรับทั้ง "ผู้เช่า: ... โทร: 08x" และ "ผู้เช่า ... 08x")
  const tenantMatches = notes.matchAll(
    /ผู้เช่า(?:\s*\d+)?\s*:[^|\n\]]*?(?:โทร\s*:?\s*)?(0[689]\d[\s-]?\d{3}[\s-]?\d{4})/gi
  );
  for (const m of tenantMatches) {
    pushUnique(tenantPhones, m[1]);
  }

  // กวาดเบอร์เจ้าของจาก notes (รองรับทั้ง "เจ้าของ: ... โทร: 08x" และ "เจ้าของ ... 08x")
  const ownerMatches = notes.matchAll(
    /เจ้าของ(?:\s*\d+)?\s*:[^|\n\]]*?(?:โทร\s*:?\s*)?(0[689]\d[\s-]?\d{3}[\s-]?\d{4})/gi
  );
  for (const m of ownerMatches) {
    pushUnique(ownerPhones, m[1]);
  }

  // ดึงสำรองจากแฟ้มห้อง bhub_units หากใน notes ไม่มีเบอร์
  if (tenantPhones.length === 0) {
    pushUnique(tenantPhones, matchedUnit?.current_tenant_phone);
  }
  if (ownerPhones.length === 0) {
    pushUnique(ownerPhones, matchedUnit?.current_owner_phone);
  }

  // กรณียังขาดอีกฝ่าย ให้ดึงเบอร์อื่นใน notes ที่ยังไม่ถูกใช้มาเติมให้ครบ
  const allPhonesInNotes = Array.from(
    notes.matchAll(/(0[689]\d[\s-]?\d{3}[\s-]?\d{4})/g)
  ).map((m) => m[1].trim());
  const unassignedPhones = allPhonesInNotes.filter(
    (p) => !tenantPhones.includes(p) && !ownerPhones.includes(p)
  );

  if (hasTenantCondition && tenantPhones.length === 0 && unassignedPhones.length > 0) {
    pushUnique(tenantPhones, unassignedPhones.shift());
  }
  if (hasOwnerCondition && ownerPhones.length === 0 && unassignedPhones.length > 0) {
    pushUnique(ownerPhones, unassignedPhones.shift());
  }

  const list: MeetingContactItem[] = [];
  const pushGroup = (phones: string[], rolePrefix: string) => {
    phones.forEach((p, idx) => {
      list.push({
        roleLabel: phones.length > 1 ? `${rolePrefix} ${idx + 1}` : rolePrefix,
        phone: p,
        telHref: p.replace(/[^+\d]/g, ''),
        isPrimary: false,
      });
    });
  };

  if (hasTenantCondition && !hasOwnerCondition) {
    pushGroup(tenantPhones, 'ผู้เช่า');
  } else if (hasOwnerCondition && !hasTenantCondition) {
    pushGroup(ownerPhones, 'เจ้าของ');
  } else if (hasTenantCondition && hasOwnerCondition) {
    pushGroup(tenantPhones, 'ผู้เช่า');
    pushGroup(ownerPhones, 'เจ้าของ');
  } else {
    pushGroup(tenantPhones, 'ผู้เช่า');
    pushGroup(ownerPhones, 'เจ้าของ');
    if (list.length === 0 && item.contact_phone) {
      pushUnique(tenantPhones, item.contact_phone);
      pushGroup(tenantPhones, 'ผู้ติดต่อ');
    }
  }

  if (list.length === 0) {
    const fallbackPhone =
      String(item.phone || '').trim() || allPhonesInNotes[0] || '';
    if (fallbackPhone) {
      list.push({
        roleLabel: 'ผู้ติดต่อ',
        phone: fallbackPhone,
        telHref: fallbackPhone.replace(/[^+\d]/g, ''),
        isPrimary: true,
      });
    }
  } else {
    list[0].isPrimary = true;
  }

  return list;
}
