import type { PoiKind } from './worldMap';

export interface InteriorArea { icon: string; name: string; desc: string }

/** Cấu trúc bên trong đặc trưng của từng loại địa điểm (2–3 khu vực). */
export const INTERIORS: Partial<Record<PoiKind, readonly InteriorArea[]>> = {
  supermarket: [
    { icon: '🥫', name: 'Kệ hàng thực phẩm', desc: 'Dãy kệ đổ ngổn ngang, còn nhiều đồ ăn chưa hỏng.' },
    { icon: '🥫', name: 'Quầy đồ hộp', desc: 'Đồ hộp và hàng khô bám bụi sau quầy thu ngân.' },
    { icon: '🧊', name: 'Kho đông lạnh', desc: 'Kho lạnh mất điện, mùi nồng nặc, quái hay ẩn nấp.' },
  ],
  store: [
    { icon: '🧱', name: 'Quầy bán hàng', desc: 'Tủ kính vỡ, vẫn còn ít đạn và đồ lặt vặt.' },
    { icon: '📦', name: 'Kho sau cửa hàng', desc: 'Thùng hàng chất đống, nhiều phế liệu hữu ích.' },
  ],
  hospital: [
    { icon: '🚑', name: 'Phòng cấp cứu', desc: 'Giường bệnh đổ nát, dị thể lảng vảng quanh các băng ca.' },
    { icon: '💊', name: 'Kho thuốc', desc: 'Tủ thuốc khóa kín, nhiều thuốc quý nhưng canh gác nghiêm.' },
    { icon: '🧰', name: 'Tủ vật tư y tế', desc: 'Băng gạc, hóa chất và dụng cụ y tế còn nguyên.' },
  ],
  gas: [
    { icon: '⛽', name: 'Cột bơm', desc: 'Các cột bơm rỉ sét, còn sót nhiên liệu trong bồn.' },
    { icon: '🏪', name: 'Cửa hàng tiện lợi', desc: 'Quầy nhỏ bên cạnh, có đạn và đồ ăn vặt.' },
    { icon: '🛢️', name: 'Bồn chứa ngầm', desc: 'Khu bồn dầu tối tăm, nguy hiểm nhưng giàu nhiên liệu.' },
  ],
  factory: [
    { icon: '⚙️', name: 'Dây chuyền sản xuất', desc: 'Máy móc hỏng, nhiều sắt vụn và linh kiện.' },
    { icon: '🧪', name: 'Kho hóa chất', desc: 'Thùng phuy rò rỉ, hóa chất công nghiệp giá trị.' },
    { icon: '🪖', name: 'Phòng bảo vệ', desc: 'Còn sót ít đạn và nhiên liệu dự phòng.' },
  ],
  nest: [
    { icon: '🕸️', name: 'Hang ổ chính', desc: 'Nơi bầy quái tụ tập, đầy tơ nhện và xác chết.' },
    { icon: '🥚', name: 'Ổ trứng', desc: 'Dị thể non nở liên tục; dọn sạch sẽ phá được tổ.' },
    { icon: '💎', name: 'Kho báu của bầy', desc: 'Đồ nhặt được từ nạn nhân, có thể rớt vũ khí.' },
  ],
  player: [
    { icon: '🏚️', name: 'Căn cứ bỏ hoang', desc: 'Nơi trú ẩn của người sống sót đã rời đi.' },
    { icon: '📦', name: 'Kho dự trữ', desc: 'Còn sót vài thùng đồ.' },
  ],
};
