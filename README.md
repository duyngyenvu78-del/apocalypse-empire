# Apocalypse Empire

Web game 2D sinh tồn hậu tận thế (màn hình dọc, mobile-first). React + TypeScript + Vite + Zustand.

```bash
npm install
npm run dev        # chạy game (mở bằng điện thoại cùng mạng qua địa chỉ Network)
npm run build      # typecheck + build production
npm run balance    # in bảng cân bằng vũ khí / công thức / độ khó theo ngày
npm run sim [n]    # bot mô phỏng n lần chơi 80 ngày để kiểm tra nhịp kinh tế
```

## Kiến trúc thư mục

```
src/
├─ core/          Kiểu dữ liệu, công thức cân bằng, RNG, tiện ích state. KHÔNG phụ thuộc React.
│  ├─ types.ts        mọi interface (GameState, WeaponDef, Run, ...)
│  ├─ balance.ts      TOÀN BỘ con số cân bằng (độ khó theo ngày, giá, hồi máu, ...)
│  ├─ rng.ts          RNG tiêm được (test/sim dùng seededRng)
│  ├─ result.ts       Result = ok(state) | fail(error)
│  └─ stateUtils.ts   trạng thái khởi tạo, cộng/trừ tài nguyên
├─ data/          Dữ liệu tĩnh (thêm nội dung = thêm dữ liệu, ít sửa code)
│  ├─ weapons.ts      16 vũ khí SINH TỰ ĐỘNG từ 4 loại × 4 cấp → cân bằng nhất quán
│  ├─ monsters.ts     quái + trùm, mở khóa theo ngày (minDay)
│  ├─ locations.ts    Siêu thị / Cửa hàng / Bệnh viện (bảng loot, độ nguy hiểm)
│  └─ crops.ts, resources.ts, recipes.ts (công thức sinh tự động), shop.ts (cửa hàng + quảng cáo)
├─ systems/       Logic game THUẦN (state vào → Result ra), dễ test, không đụng UI/localStorage
│  ├─ combat.ts       sinh quái theo ngày, tính sát thương
│  ├─ expedition.ts   chuyến đi nhiều phòng: chiến đấu, loot, rút lui/đi sâu, chết
│  ├─ survival.ts     kết thúc ngày: ăn uống, nghỉ ngơi, sang ngày mới
│  └─ farming.ts, crafting.ts, economy.ts, ads.ts
├─ store/
│  ├─ gameStore.ts    Zustand + persist: gọi systems, lưu vào localStorage
│  └─ uiStore.ts      tab, toast, modal (không lưu)
├─ services/      Cổng ra thế giới ngoài; chọn cài đặt ở services/index.ts (composition root)
│  ├─ storage/        localStorageAdapter (StateStorage của zustand)
│  ├─ ads/            AdService + MockAdService (quảng cáo mô phỏng 3 giây)
│  └─ remote/         LeaderboardService / AllianceService (interface) + bản Local/Offline
├─ ui/            React: layout/AppShell, screens/{Base,Map,Expedition,Inventory,Shop}, components/
└─ styles/global.css
```

Quy tắc phụ thuộc: `ui → store → systems → data/core`. `systems` và `core` không import React/zustand.

## Cơ chế chính

- **Ngày sinh tồn**: bắt đầu Ngày 1, mỗi ngày có 3 ⚡ (mỗi chuyến đi −1). "Kết thúc ngày": ăn `2 + ⌊(ngày−1)/7⌋` thực phẩm (thiếu thì mất máu), hồi 50% máu, cây lớn thêm 1 ngày.
- **Quái theo ngày**: máu/sát thương/thưởng nhân theo `hpScale/atkScale/rewardScale(day)`. Quái mới mở khóa ở Ngày 1/2/6/10/15/20 (Zombie, Chó dại né, Lính giáp dày, Zombie độc, Dị thể hồi máu, Khổng lồ). Tinh anh 👑 xuất hiện ngày càng nhiều; Trùm ở phòng cuối vào các ngày chia hết cho 10.
- **Chuyến đi**: 4–5 phòng; sau mỗi phòng chọn *Đi sâu hơn* (loot ×1.2/phòng, rủi ro cao) hoặc *Rút lui*. Chết = mất toàn bộ loot chuyến + 10% Vàng + hết thể lực. Bỏ chạy giữ 70% loot.
- **Vũ khí**: Dao (chí mạng), Gậy (choáng), Kiếm (sát thương, xuyên giáp nhẹ), Súng (xuyên giáp mạnh, tốn đạn) × Sơ/Trung/Cao/Hiếm. Giá = `atk × 15 × hệ số loại × phụ phí cấp`; Hiếm chỉ mua bằng 💎 (giá = vàng/20) hoặc rớt/rương quảng cáo.
- **Lưu game**: localStorage key `apocalypse-empire.save` (có `version` + hàm `migrate`).

## Gắn Supabase sau này

1. `services/remote/`: viết `SupabaseLeaderboardService` và `SupabaseAllianceService` implements các interface trong `types.ts` (gợi ý schema ở đầu file đó).
2. `services/storage/`: viết adapter `StateStorage` đồng bộ save lên cloud (hoặc đồng bộ song song với localStorage).
3. Đổi các dòng ở `services/index.ts`. `GameState.profile.playerId` đã có sẵn làm khóa người chơi; `endDay` đã gọi `leaderboardService.submitScore`.
4. Thêm màn Liên minh/Xếp hạng vào `ui/screens` và một tab trong `AppShell`.

Lưu ý: save nằm ở client nên điểm xếp hạng chưa chống gian lận; khi lên Supabase nên xác thực điểm phía server (Edge Function).

## Chưa làm trong MVP

Âm thanh, sprite thật (đang dùng emoji + CSS), nạp Kim cương bằng tiền thật, UI Liên minh/Bảng xếp hạng, nhiệm vụ hằng ngày, sự kiện đêm (quái tấn công căn cứ).
