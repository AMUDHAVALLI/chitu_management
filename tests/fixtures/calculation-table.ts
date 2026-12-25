/** The owner's required calculation table, in rupees. Used by both engines. */
export const CALCULATION_TABLE = [
  // chit, seats, comm bps, auction, payout, due paise, kasir paise
  { chit: 200000, seats: 25, bps: 300, auction: 18500, payout: 181500, due: 750000, kasir: 50000 },
  { chit: 150000, seats: 25, bps: 300, auction: 76200, payout: 73800, due: 313200, kasir: 286800 },
  { chit: 100000, seats: 25, bps: 300, auction: 31200, payout: 68800, due: 287200, kasir: 112800 },
  { chit: 500000, seats: 20, bps: 300, auction: 211000, payout: 289000, due: 1520000, kasir: 980000 },
  { chit: 50000, seats: 20, bps: 300, auction: 19600, payout: 30400, due: 159500, kasir: 90500 },
  { chit: 50000, seats: 20, bps: 300, auction: 1550, payout: 48450, due: 249750, kasir: 250 },
  { chit: 50000, seats: 20, bps: 300, auction: 1500, payout: 48500, due: 250000, kasir: 0 },
  { chit: 40000, seats: 20, bps: 200, auction: 11600, payout: 28400, due: 146000, kasir: 54000 },
];
