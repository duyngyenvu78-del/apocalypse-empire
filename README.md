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
│  ├─ survival.ts     ăn uống, nghỉ đêm, nhân đôi hồi phục (xem thêm clock.ts: chu kỳ ngày-đêm)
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

- **Ngày – đêm**: đồng hồ thật chạy chu kỳ ngày/đêm (không còn nút "Kết thúc ngày"); ngày sinh tồn tăng theo ngày thật (00:00 giờ VN). Cần ăn `2 + ⌊(ngày−1)/7⌋` thực phẩm mỗi ngày, hết đêm hồi máu, cây lớn theo thời gian.
- **Năng lượng ⚡**: tự hồi +1 mỗi `BALANCE.energy.regenSec` giây theo đồng hồ thật (tới `BALANCE.energy.max`; Nhà ở càng cao hồi càng nhanh). Mua thêm bằng quảng cáo / Vàng / Kim cương, có trần `ENERGY_SHOP.cap`, giới hạn lượt/ngày và giá tăng dần (systems/energy.ts).
- **Quái theo ngày**: máu/sát thương/thưởng nhân theo `hpScale/atkScale/rewardScale(day)`. Quái mới mở khóa ở Ngày 1/2/6/10/15/20 (Zombie, Chó dại né, Lính giáp dày, Zombie độc, Dị thể hồi máu, Khổng lồ). Tinh anh 👑 xuất hiện ngày càng nhiều; Trùm ở phòng cuối vào các ngày chia hết cho 10.
- **Chuyến đi**: 4–5 phòng; sau mỗi phòng chọn *Đi sâu hơn* (loot ×1.2/phòng, rủi ro cao) hoặc *Rút lui*. Chết = mất toàn bộ loot chuyến + 10% Vàng + hết năng lượng. Bỏ chạy giữ 70% loot.
- **Vũ khí**: Dao (chí mạng), Gậy (choáng), Kiếm (sát thương, xuyên giáp nhẹ), Súng (xuyên giáp mạnh, tốn đạn) × 5 bậc Thường/Hiếm/Sử thi/Huyền thoại/Thần thoại. Giá = `atk × 15 × hệ số loại × phụ phí cấp`; Sử thi/Huyền thoại có thể mua bằng 💎 (giá = vàng/20 × hệ số), nhưng mọi bậc từ Hiếm trở lên đều kiếm được miễn phí (bản đồ, trùm, rương, ghép mảnh); Kim cương chỉ là đường tắt.
- **Lưu game**: localStorage key `apocalypse-empire.save` (có `version` + hàm `migrate`).

## Supabase

Đã có đăng nhập và đồng bộ save lên đám mây (`services/cloud.ts`; `settings` có đăng xuất giữ save cục bộ). Bảng xếp hạng/Liên minh/Chat/Lãnh thổ vẫn chạy bản offline (`services/remote/Offline*`), chưa nối server.

### Còn lại để gắn server

1. `services/remote/`: viết `SupabaseLeaderboardService` và `SupabaseAllianceService` implements các interface trong `types.ts` (gợi ý schema ở đầu file đó).
2. `services/storage/`: viết adapter `StateStorage` đồng bộ save lên cloud (hoặc đồng bộ song song với localStorage).
3. Đổi các dòng ở `services/index.ts`. `GameState.profile.playerId` đã có sẵn làm khóa người chơi; `endDay` đã gọi `leaderboardService.submitScore`.
4. Thêm màn Liên minh/Xếp hạng vào `ui/screens` và một tab trong `AppShell`.

Lưu ý: save nằm ở client nên điểm xếp hạng chưa chống gian lận; khi lên Supabase nên xác thực điểm phía server (Edge Function).

## Chưa làm trong MVP

Sprite thật (đang dùng emoji + CSS + bộ biểu tượng SVG `ui/components/Icon.tsx`), nạp Kim cương bằng tiền thật (cổng thanh toán còn "Sắp ra mắt"), máy chủ cho Liên minh/Bảng xếp hạng/Chat, chống gian lận điểm phía server.
