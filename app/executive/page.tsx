<header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-1.5 h-8 rounded-full bg-[#2596BE]" />
              <div>
                <h1 className="text-lg sm:text-xl font-bold text-[#0B2545] tracking-tight">
                  แฟ้มประวัติห้อง (BHub Assistant)
                </h1>
                <p className="text-xs text-slate-500">
                  บัญชีที่ใช้งานอยู่: <strong className="text-slate-700">{currentAccountLabel}</strong>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={loadAllTables}
                className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer"
              >
                รีเฟรชข้อมูล
              </button>
              <Link
                href="/"
                className="px-4 py-2 rounded-lg bg-[#0B2545] hover:bg-[#143968] text-white text-xs font-semibold transition"
              >
                ← กลับ Dashboard
              </Link>
            </div>
          </div>

          <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/care-tracker"
                className="px-3 py-1.5 rounded-lg bg-[#2596BE] hover:bg-[#1E7FA2] text-white font-semibold transition"
              >
                ติดตามงาน &amp; คิดค่าน้ำ/ประกัน
              </Link>

              <button
                type="button"
                onClick={() => setBellOpen((prev) => !prev)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold transition cursor-pointer flex items-center gap-1.5"
              >
                <span>แจ้งเตือนจาก AG</span>
                {unreadAssistantBellCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold">
                    {unreadAssistantBellCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setAwaitingQueueOnly((prev) => !prev);
                  setStatusFilter('ALL');
                  setWinbackDueOnly(false);
                }}
                className={`px-3 py-1.5 rounded-lg border font-semibold transition cursor-pointer ${
                  awaitingQueueOnly
                    ? 'bg-[#0B2545] text-white border-[#0B2545]'
                    : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300'
                }`}
              >
                ทำตลาดรอ / รอลงคิว AG ({awaitingQueueUnits.length})
              </button>

              <button
                type="button"
                onClick={() => setShowAlertsDrawer((prev) => !prev)}
                className={`px-3 py-1.5 rounded-lg border font-semibold transition cursor-pointer ${
                  showAlertsDrawer
                    ? 'bg-[#0B2545] text-white border-[#0B2545]'
                    : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300'
                }`}
              >
                หมดสัญญา 45/30 วัน ({totalAlerts})
              </button>

              <button
                type="button"
                onClick={() => {
                  setWinbackDueOnly((prev) => !prev);
                  setAwaitingQueueOnly(false);
                  setStatusFilter('ALL');
                }}
                className={`px-3 py-1.5 rounded-lg border font-semibold transition cursor-pointer ${
                  winbackDueOnly
                    ? 'bg-[#0B2545] text-white border-[#0B2545]'
                    : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300'
                }`}
              >
                ครบกำหนดทักเจ้าของเก่า ({winbackDueUnits.length})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowTransferReport((prev) => !prev)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold transition cursor-pointer"
              >
                ประวัติการโอนห้อง ({transferredRoomsSummary.length})
              </button>
              <Link
                href="/employees"
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold transition"
              >
                พนักงาน &amp; สถานะ
              </Link>
              <Link
                href="/executive"
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold transition"
              >
                ภาพรวมผู้บริหาร
              </Link>
            </div>
          </div>
        </div>
      </header>
