export type Moment = {
  id: string;
  name: string;
  message: string;
  width: number;
  height: number;
  createdAt: string;
  photoUrl: string;
  thumbUrl: string;
};

export type MomentPage = {
  items: Moment[];
  total: number;
  /** Truyền lại qua ?before= để lấy trang kế tiếp; null là đã hết. */
  next: string | null;
};

export const NAME_MAX = 40;
export const MESSAGE_MAX = 160;
