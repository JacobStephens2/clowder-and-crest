import { nonogramStage } from '../stages/nonogram';
const CAT = ['##......##', '###....###', '##########', '#.#.##.#.#', '##########', '####..####', '##.####.##', '###....###', '.########.', '..######..'];
/** The cat face, two thirds laid. */
export const sample = () => nonogramStage({ left: 65, top: 190, cell: 31, gap: 1, size: 10, cellAt: (r, c) => (r < 7 && CAT[r][c] === '#' ? 1 : 0), solved: () => false });
