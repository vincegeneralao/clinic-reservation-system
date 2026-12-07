export interface Doctor {
  id: number;
  name: string;
  specialisation: string;
  registrationNumber: string;
}

export interface DoctorPayload {
  name: string;
  specialisation: string;
  registrationNumber: string;
}

export interface MeResponse {
  username: string;
  roles: string[];
}

export type DayOfWeek =
  | 'MONDAY'
  | 'TUESDAY'
  | 'WEDNESDAY'
  | 'THURSDAY'
  | 'FRIDAY'
  | 'SATURDAY'
  | 'SUNDAY';

export interface Availability {
  id: number;
  dayOfWeek: DayOfWeek;
  /** ISO local time string emitted by Jackson, e.g. "09:00" or "09:00:00". */
  startTime: string;
  /** ISO local time string emitted by Jackson, e.g. "17:00" or "17:00:00". */
  endTime: string;
}

export interface ReservationPayload {
  doctorId: number;
  /** ISO date string, e.g. "2026-11-02". */
  reservationDate: string;
  /** Local time string, e.g. "09:00". */
  startTime: string;
  /** Local time string, e.g. "09:30". */
  endTime: string;
  consultationDetails: string;
}

export interface Reservation {
  id: number;
  patientUsername: string;
  doctorId: number;
  doctorName: string;
  reservationDate: string;
  startTime: string;
  endTime: string;
  consultationDetails: string;
}

export type ReportTimeframe = 'WEEKLY' | 'MONTHLY';

/** Admin-only schedule status filter for the availability report. */
export type ReportStatusFilter = 'AVAILABLE' | 'RESERVED';

export type ReportStatus = 'Available' | 'Reserved';

export interface SummaryReportRow {
  doctorId: number;
  doctorName: string;
  specialisation: string;
  date: string;
  dayOfWeek: string;
  timeWindow: string;
  status: ReportStatus;
}
