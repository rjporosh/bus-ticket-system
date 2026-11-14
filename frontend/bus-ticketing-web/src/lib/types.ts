export interface Paged<T> {
  items: T[];
  pageNumber: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
}

export interface UserSummary { id: string; username: string; email: string; fullName: string; role: string; boothName: string | null }
export interface AuthResponse { accessToken: string; accessTokenExpiresAtUtc: string; refreshToken: string; refreshTokenExpiresAtUtc: string; user: UserSummary }

export interface Station { id: string; name: string; city: string; address: string | null; isActive: boolean }
export interface RouteDto { id: string; name: string; originStationId: string; originStationName: string; destinationStationId: string; destinationStationName: string; distanceKm: number; estimatedDurationMinutes: number; isActive: boolean }
export interface Bus { id: string; number: string; registrationNumber: string; operatorName: string; totalSeats: number; isActive: boolean; seatLayoutRows: number; seatLayoutColumns: number }
export interface Schedule { id: string; busId: string; busNumber: string; routeId: string; routeName: string; departureTime: string; arrivalTime: string; daysOfWeek: number; effectiveFrom: string; effectiveTo: string | null; fareAmount: number; status: number }
export interface Trip { scheduleId: string; busId: string; busNumber: string; routeName: string; departureTime: string; arrivalTime: string; fareAmount: number; totalSeats: number; availableSeats: number }

export interface Seat {
  seatId: string; seatNumber: string; rowLabel: string; columnNumber: number; class: number;
  isInService: boolean; isSold: boolean; isDriver?: boolean; visualRow?: number | null; visualCol?: number | null;
  passengerName?: string | null; passengerGender?: string | null; passengerAge?: number | null;
}

export const TicketStatus = { Sold: 0, Cancelled: 1 } as const;
export const PaymentMethod = { Cash: 0, MockCard: 1, MockMobileBanking: 2 } as const;

export interface Ticket {
  id: string; ticketNumber: string; scheduleId: string; busNumber: string; routeName: string; seatId: string; seatNumber: string;
  travelDate: string; departureTime: string; passengerName: string; mobileNumber: string; nidOrPassport: string | null;
  gender: string | null; age: number | null; remarks: string | null; fareAmount: number; status: number;
  soldByUsername: string; soldAtUtc: string; cancellationReason: string | null; cancelledAtUtc: string | null;
  paymentStatus: number | null; paymentTransactionRef: string | null;
}

export interface DashboardSummary {
  date: string; totalSeats: number; soldSeats: number; availableSeats: number; totalSales: number;
  routeWiseSales: { routeName: string; soldTickets: number; availableSeats: number; totalSales: number }[];
  busWiseSeatStatus: { busNumber: string; routeName: string; departureTime: string; availableSeats: number; totalSeats: number }[];
}

export type FieldKey = "ticketNumber" | "passengerName" | "mobileNumber" | "route" | "bus" | "seat" | "travelDate" | "departure" | "fare" | "status" | "qr";
export interface FieldPlacement { key: FieldKey; x: number; y: number; fontSize: number; color: string; bold: boolean; visible: boolean }
export interface TicketTemplate { busId: string; hasTemplate: boolean; fileName: string | null; contentType: string | null; revision: number; usesDefaultLayout: boolean; fields: FieldPlacement[] }

/** Realtime payloads (see TicketHub.Events on the server). */
export interface SeatStatusChanged { scheduleId: string; travelDate: string; seatId: string; seatNumber: string; isSold: boolean; at: string }
export interface TicketTemplateChanged { busId: string; revision: number; hasTemplate: boolean }
