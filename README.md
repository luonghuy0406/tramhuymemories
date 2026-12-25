# tramhuymemories

Khoảnh khắc cưới.

Khách quét mã QR, chụp một tấm, ghi tên và lời chúc, gửi cho dâu rể. Không cần cài app hay đăng nhập.

- `/`: máy ảnh; vuốt lên là album (camera tự tắt), chạm một ảnh để xem dạng quạt
- `/dau-re`: góc của dâu rể (cần mật mã): mã QR, tải tất cả ảnh + lời chúc, xoá ảnh

## Chạy thử

    npm run dev

Chưa nối Supabase vẫn chạy được: ảnh lưu tạm trong thư mục `.data/`.

## Nối Supabase

1. Tạo project miễn phí tại supabase.com.
2. Mở SQL Editor, dán và chạy `supabase/schema.sql` (tạo bảng và nơi chứa ảnh).
3. Chép `.env.example` thành `.env.local`, điền Project URL, Secret key và mật mã của dâu rể.
4. Khởi động lại `npm run dev`, gửi thử một tấm.

## Đưa lên mạng (Vercel)

Trang chính thức: https://tramhuymemories.vercel.app (đổi trong `lib/wedding.ts`, mã QR lấy theo địa chỉ này).

Đẩy code lên GitHub, import vào Vercel, thêm 3 biến trong `.env.example` rồi deploy.
Máy ảnh trong trang chỉ mở được qua https. 

## Tuỳ chỉnh

- Tên dâu rể, ngày cưới, lời chúc gợi ý: `lib/wedding.ts`
- Khung hình: file trong `public/frames/`, danh sách ở `lib/frames.json` (tên khung, chỗ nới cho ảnh ngang)
- Sticker: file trong `public/stickers/`, danh sách ở `lib/stickers.json`
- Màu sắc: đầu file `app/globals.css`

## Toàn màn hình (Android)

Tự bật ở lần chạm đầu tiên, tạm thoát khi gõ chữ. Trình duyệt không cho bật trước khi khách chạm.
Mã nằm ở `components/useFullscreen.ts`.

## Gửi nền

Bấm gửi là chụp tiếp được ngay; ảnh xếp hàng gửi lần lượt (`components/useOutbox.ts`).
Mất mạng thì tự gửi lại, lỡ đóng trang thì lần mở sau gửi tiếp.

`vercel.json` đặt server ở Dublin (`dub1`) cho gần Supabase. Nếu chuyển Supabase sang Singapore thì đổi thành `sin1`.

## Lưu ý gói miễn phí

- Supabase cho 1 GB lưu trữ và tạm dừng project nếu khoảng 1 tuần ít hoạt động.
  `vercel.json` gọi album mỗi ngày để giảm khả năng này, nhưng hãy mở thử trang trước ngày cưới.
- Ai có link đều xem được album và gửi được ảnh. Sau tiệc, nhớ tải toàn bộ ảnh về máy.

## Nguồn hình

Khung và sticker do dâu rể tự tạo bằng AI, tách nền từ các hình gốc trong thư mục `khung/` (không đưa lên git).
