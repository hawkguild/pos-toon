# POS Screen Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ออกแบบแถบบนและหน้าขายใหม่ให้ทันสมัย ไม่ล้น และใช้บนมือถือได้

**Architecture:** แก้เฉพาะ JSX และ class ใน component เดิม ไม่แตะ POSContext
ตะกร้าใช้ DOM ชุดเดียว: จอคอมเป็นคอลัมน์ขวา มือถือเป็นแผงเลื่อนขึ้นจากล่าง

**Tech Stack:** React 19, Tailwind 4, lucide-react, Playwright (มีในเครื่องพัฒนา)

**Spec:** docs/superpowers/specs/2026-12-24-pos-screen-redesign-design.md

## Global Constraints
- ห้ามเปลี่ยนการคิดเงิน สต็อก โปรโมชัน สิทธิ์ PIN คีย์ลัด หรือการเก็บข้อมูล
- สีหลักใช้ class `emerald-*` เท่านั้น (ธีมร้านแทนค่าสีผ่านชุดนี้)
- โหมดมืดพึ่ง override ใน `src/index.css`: ใช้ `bg-white`, `bg-slate-50/100`, `border-slate-200`, `text-slate-*`
- ข้อความ UI ภาษาไทย ใช้คำเดิมของแอป
- ตรวจที่ 1366x768 และ 390x844

## Review Focus
- ชื่อร้านยาวหรือว่าง: ตัดด้วย … บรรทัดเดียว แถบบนไม่สูงขึ้น (Task 1)
- หมวดสินค้าจำนวนมาก: เลื่อนแนวนอน หน้าไม่เลื่อนข้าง (Task 2)
- ตะกร้าหลายรายการพร้อมแผงกัญชาบนจอเตี้ย: ปุ่มชำระเงินยังเห็น รายการเลื่อนในตัว (Task 3)
- เปิดตะกร้ามือถือแล้วขยายจอ: กลับเป็นคอลัมน์ปกติ ไม่มีฉากหลังค้าง (Task 3)
- หน้าต่างชำระเงิน/โปรโมชันที่เปิดจากตะกร้ามือถือ: อยู่เหนือตะกร้า (Task 3)

---

### Task 1: ชุดตรวจหน้าจอ และแถบบน

**Files:** Create `scripts/verify-pos-ui.cjs`; Modify `src/components/Navbar.tsx`

**Interfaces:** Produces `node scripts/verify-pos-ui.cjs <url> <outDir>` (exit 0 = ผ่าน) ซึ่ง Task 2-3 เพิ่มข้อตรวจต่อ

- [ ] **Step 1: เขียนชุดตรวจ** ล็อกอินด้วยบัญชี demo `admin` จาก `src/data/initialData.ts`, บล็อก `localhost:54321`, ถ่ายภาพสองขนาด ทั้งสว่างและมืด ตรวจว่า:
  - `document.documentElement.scrollWidth <= innerWidth`
  - `header` สูงไม่เกิน 72px และทุกปุ่มที่มองเห็นใน `header` อยู่ในกรอบของ `header` และจอ
- [ ] **Step 2: รันกับโค้ดปัจจุบัน** (`npx vite --port=3999`) ต้อง FAIL ที่ข้อ header
- [ ] **Step 3: แก้ Navbar** แถวเดียว `h-16`: โลโก้, ชื่อร้าน `truncate`, สถานะ Cloud (จอเล็กเหลือจุดสี), ปุ่ม ⓘ, ปุ่มผู้ใช้/เมนู
  - ลบป้าย `B.E. 2569 Compliant`, บรรทัดหมวด, ปุ่มออกจากระบบ, ป้ายใบอนุญาตออกจากแถบ
  - หน้าต่าง ⓘ เพิ่ม `ใบอนุญาตสมุนไพร: {cannabisLicenseNo}`, `อย. กระท่อม: {kratomFdaNo}`, `B.E. 2569 Compliant`
  - ปุ่มโหมดมืดและธีมมีในเมนูอยู่แล้ว: เอาออกจากแถบ ย้ายสวิตช์เสียง (`soundEnabled`) เข้าเมนู
  - เมนู dropdown กว้างไม่เกิน `calc(100vw - 1.5rem)` สูงไม่เกิน `calc(100dvh - 5rem)` เลื่อนได้
- [ ] **Step 4:** `npm run lint && npm run build` และชุดตรวจ PASS
- [ ] **Step 5: Commit** `feat(ui): simplify top bar`

### Task 2: แถบค้นหา หมวด และการ์ดสินค้า

**Files:** Modify `src/components/pos/POSTerminal.tsx`, `scripts/verify-pos-ui.cjs`

**Interfaces:** Produces state `isMoreMenuOpen: boolean`

- [ ] **Step 1: เพิ่มข้อตรวจ** ปุ่ม `เพิ่มเติม` มองเห็น; เปิดแล้วเห็น `ประวัติบิล/คืนสินค้า`, `เมนูด่วน`, `เพิ่มเมนู`, `คีย์ลัด`; `F2` โฟกัสช่องค้นหา, `F3` โฟกัสช่องบาร์โค้ด, `Alt+2` เลือกหมวดแรก
- [ ] **Step 2: รัน** ต้อง FAIL ที่ `เพิ่มเติม`
- [ ] **Step 3: แก้ฝั่งสินค้า**
  - ช่องค้นหาและช่องบาร์โค้ดยังแยกกัน (คง ref และ submit เดิม) `text-sm` สูง 44px มือถือซ้อนสองแถว ปุ่มกล้องอยู่ข้างช่องบาร์โค้ด
  - เมนู `เพิ่มเติม` เรียก handler เดิม คงไอคอนแม่กุญแจ/PIN ของแคชเชียร์ ปิดเมื่อคลิกข้างนอก เลือกรายการ หรือ `Escape`
  - หมวด: แถวเดียว `overflow-x-auto` ป้าย `Alt+n` ย้ายไปเป็น `title`
  - การ์ด: กริด 2 / 3 (`sm`) / 4 (`xl`) คอลัมน์ รูปเต็มกว้าง `aspect-[4/3] object-cover`, ชื่อ `text-sm line-clamp-2`, คงรหัส ป้ายสถานะ สายพันธุ์ คงเหลือ ราคา ปุ่ม + ขนาด 36px
  - เอา `p-3 sm:p-5` ของกล่องนอกออก (`main` มี padding แล้ว)
- [ ] **Step 4:** lint, build, ชุดตรวจ PASS
- [ ] **Step 5: Commit** `feat(ui): redesign product catalog`

### Task 3: ตะกร้า และแถบตะกร้ามือถือ

**Files:** Modify `src/components/pos/POSTerminal.tsx`, `src/App.tsx`, `scripts/verify-pos-ui.cjs`

**Interfaces:** Produces state `isMobileCartOpen: boolean`

- [ ] **Step 1: เพิ่มข้อตรวจ**
  - 1366x768: เพิ่มสินค้า 6 รายการรวมกัญชา 1 แล้วปุ่ม `ชำระเงิน` อยู่ในจอ
  - 390x844: เห็นแถบ `ตะกร้า` พร้อมยอดตรงกับยอดสุทธิ; กดแล้วเห็น `ชำระเงิน`; ปุ่มปิดและ `Escape` ปิดได้
  - ขยายเป็น 1366 ขณะเปิด: ไม่มีฉากหลัง ตะกร้าอยู่คอลัมน์ขวา
- [ ] **Step 2: รัน** ต้อง FAIL ที่ข้อปุ่มชำระเงิน/แถบตะกร้า
- [ ] **Step 3: แก้ตะกร้า**
  - `lg`: `sticky top-20 h-[calc(100dvh-6rem)] flex flex-col` หัว/สมาชิก/กัญชาเลื่อนร่วมกับรายการใน `flex-1 overflow-y-auto min-h-0` ยอดรวมและปุ่มชำระอยู่ล่างคงที่
  - ต่ำกว่า `lg`: ซ่อน เว้นแต่ `isMobileCartOpen` → `fixed inset-x-0 bottom-0 h-[85dvh] z-30` พร้อมฉากหลังและปุ่มปิด (modal เดิมเป็น `z-50`)
  - แถบล่าง `lg:hidden fixed bottom-0`: `ตะกร้า · n รายการ ฿netTotal`
  - `Escape` ปิดแผงหลัง modal อื่น; `Alt+C` เปิดแผงก่อนโฟกัส
  - ป้ายคีย์ลัดช่องสมาชิกเขียน `F4` ผิด แก้เป็น `Alt+C`
  - `App.tsx`: footer ได้ `mb-16 lg:mb-0` เมื่อ `activeTab === 'pos'`
  - ปุ่ม +/− ในตะกร้า 32px ตัวหนังสือรายการ `text-sm`
- [ ] **Step 4:** lint, build, ชุดตรวจ PASS; เปิดดูภาพทุกภาพ; ลองชำระเงินหนึ่งบิลจนถึงใบเสร็จ
- [ ] **Step 5: Commit และ push** `feat(ui): redesign cart with mobile sheet`
