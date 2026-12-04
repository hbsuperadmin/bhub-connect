const [searchQuery, setSearchQuery] = useState('');
const [statusFilter, setStatusFilter] = useState('ALL');
const [dateFilter, setDateFilter] = useState('');

<div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs mb-6 flex flex-col md:flex-row gap-3">
          <input
            type="text"
            placeholder="ค้นหาโครงการ, เลขห้อง, AG(PC/FO), เลขพัสดุ, ผู้รับเคส..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-[#F4F8FC] text-sm text-slate-900 placeholder:text-slate-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
          />
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl border border-slate-300 bg-[#F4F8FC] text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl border border-slate-300 bg-[#F4F8FC] text-sm font-semibold text-[#0B2545] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2596BE]"
          >
            <option value="ALL">ทุกสถานะ</option>
            <option value="ACTIVE">เคสที่ดำเนินการอยู่</option>
            <option value="ADMIN_UNASSIGNED">รอธุรการกดรับงาน</option>
            <option value="UNASSIGNED">รอเจ้าหน้าที่ BHub กดรับงาน</option>
            <option value="CANCELLED">เคสที่ยกเลิก</option>
          </select>
          {(searchQuery || dateFilter || statusFilter !== 'ALL') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setDateFilter('');
                setStatusFilter('ALL');
              }}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0B2545] border border-slate-300 text-xs sm:text-sm font-bold transition cursor-pointer whitespace-nowrap"
            >
              ล้างตัวกรอง (ดูทั้งหมด)
            </button>
          )}
        </div>
