{/* แถบหัวข้อด้านบนแบบเรียบ สบายตา */}
      <header className="bg-white border-b border-slate-200/80 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-2.5 h-8 rounded-full bg-[#0B2545]" />
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-[#0B2545] tracking-tight">
                แฟ้มประวัติห้อง (BHub Assistant)
              </h1>
              <p className="text-xs text-slate-500">
                ฐานข้อมูลพอร์ทห้องเช่า • ประวัติสัญญา • บันทึกการดูแลหลังการเช่า
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowAlertsDrawer((prev) => !prev)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer flex items-center gap-2 ${
                totalAlerts > 0
                  ? 'bg-amber-50/90 border-amber-200 text-amber-900 hover:bg-amber-100/80'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              <span>🔔 เคสใกล้หมดสัญญา 45/30 วัน</span>
              <span className="px-2 py-0.5 rounded-full bg-amber-500 text-white text-[11px] font-bold">
                {totalAlerts}
              </span>
            </button>

            <button
              type="button"
              onClick={loadAllTables}
              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-xs font-semibold transition cursor-pointer"
            >
              รีเฟรช
            </button>

            <Link
              href="/executive"
              className="px-3.5 py-2 rounded-xl bg-sky-50 border border-sky-200 hover:bg-sky-100 text-sky-900 text-xs font-semibold transition"
            >
              📊 ภาพรวมผู้บริหาร
            </Link>

            <Link
              href="/"
              className="px-3.5 py-2 rounded-xl bg-[#0B2545] hover:bg-[#143968] text-white text-xs font-semibold transition"
            >
              ← Dashboard
            </Link>
          </div>
        </div>
      </header>
