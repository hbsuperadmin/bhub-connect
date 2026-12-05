async function loadAllTables() {
    setLoading(true);
    try {
      // 1. โหลดตารางหลักก่อนเสมอ (bhub_units และ projects)
      const { data: unitRows, error: unitErr } = await supabase
        .from('bhub_units')
        .select('*')
        .order('bhub_code', { ascending: true });

      if (unitErr) {
        console.error('bhub_units error:', unitErr);
        setErrorMessage(`โหลดข้อมูลห้องไม่สำเร็จ: ${unitErr.message}`);
      }

      const { data: projectsData, error: projErr } = await supabase
        .from('projects')
        .select('id, project_name_en, project_name_th')
        .order('project_name_en', { ascending: true });

      if (!projErr && projectsData) {
        setMasterProjects(projectsData as ProjectOption[]);
      }

      // 2. โหลดตารางพนักงานแยกต่างหาก
      let empList: EmployeeRecord[] = [];
      const { data: empRows, error: empErr } = await supabase
        .from('bhub_employees')
        .select('display_name, thai_nickname, aliases, employment_status');

      if (!empErr && empRows) {
        empList = empRows as EmployeeRecord[];
        setEmployees(empList);
      }

      const resignedSet = new Set<string>();
      empList.forEach((emp) => {
        if (emp.employment_status === 'ลาออก') {
          if (emp.display_name) resignedSet.add(String(emp.display_name).trim().toLowerCase());
          if (emp.thai_nickname) resignedSet.add(String(emp.thai_nickname).trim().toLowerCase());
          (emp.aliases || []).forEach((al) => {
            if (al) resignedSet.add(String(al).trim().toLowerCase());
          });
        }
      });
      setResignedNamesSet(resignedSet);

      if (!unitErr && unitRows) {
        const list = (unitRows as BHubUnit[]).map((u) => {
          const agKey = (u.ag_pc || '').trim().toLowerCase();
          const isResigned =
            u.pc_status === 'ลาออก (ส่งคลังกลาง)' || (agKey && resignedSet.has(agKey));
          return {
            ...u,
            pc_status: isResigned ? 'ลาออก (ส่งคลังกลาง)' : u.pc_status || 'ยังทำงานอยู่',
          };
        });
        setUnits(list);
        if (list.length > 0) {
          setSelectedUnitId((prev) => prev || list[0].id);
        }
      }

      // 3. โหลดตารางประวัติและใบแจ้งหนี้แบบไม่บล็อกตารางหลัก
      const [
        { data: apptsData },
        { data: leaseRows },
        { data: careRows },
        { data: editRows },
        { data: invRows },
      ] = await Promise.all([
        supabase
          .from('appointments')
          .select('id, project_name, room_no, date, case_type, agent_name')
          .order('date', { ascending: false }),
        supabase
          .from('bhub_lease_history')
          .select('*')
          .order('lease_start_date', { ascending: false }),
        supabase
          .from('bhub_unit_care_logs')
          .select('*')
          .order('event_date', { ascending: false }),
        supabase
          .from('bhub_unit_edit_logs')
          .select('*')
          .order('edited_at', { ascending: false }),
        supabase
          .from('bhub_sales_invoices')
          .select('*')
          .order('invoice_date', { ascending: false }),
      ]);

      if (apptsData) setBookingRows(apptsData as BookingReferenceRow[]);
      if (leaseRows) setLeaseHistory(leaseRows as LeaseHistoryRow[]);
      if (careRows) setCareLogs(careRows as UnitCareLogRow[]);
      if (editRows) setEditLogs(editRows as UnitEditLogRow[]);
      if (invRows) setSalesInvoices(invRows as SalesInvoiceRow[]);
    } catch (err: any) {
      setErrorMessage(err?.message || 'เกิดข้อผิดพลาดในการโหลดข้อมูล');
    } finally {
      setLoading(false);
    }
  }
