// Seats 0-3. Increasing seat number = clockwise.
export const SEATS = [0, 1, 2, 3];
export const nextSeat = (seat) => (seat + 1) % 4;
export const clockwiseFrom = (start) => SEATS.map((i) => (start + i) % 4);
