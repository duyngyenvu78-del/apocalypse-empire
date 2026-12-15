/**
 * Cờ build. DEV_PURCHASES chỉ bật khi chạy `npm run dev` (Vite thay `import.meta.env.DEV` = false ở bản build),
 * nên bản production KHÔNG có đường cộng kim cương miễn phí. Không đọc từ localStorage/URL để người chơi không tự bật được.
 * (Dùng `?.` để các script tsx ngoài Vite vẫn import được.)
 */
export const DEV_PURCHASES: boolean = import.meta.env?.DEV === true;
