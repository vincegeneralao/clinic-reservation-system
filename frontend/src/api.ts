import axios, { AxiosError } from 'axios';
import type {
  Availability,
  Doctor,
  ReportTimeframe,
  Reservation,
  ReservationPayload,
  SummaryReportRow,
} from './types';

const STORAGE_KEY = 'clinic-reservation.auth-header';

let authHeaderValue: string | null = (() => {
  try {
    return window.sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
})();

const api = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  if (authHeaderValue !== null) {
    config.headers.Authorization = authHeaderValue;
  }
  return config;
});

export function setCredentials(username: string, password: string): void {
  const rawCredentials = `${username}:${password}`;
  authHeaderValue = `Basic ${window.btoa(rawCredentials)}`;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, authHeaderValue);
  } catch {
    // Storage unavailable (private mode); credentials stay in memory only.
  }
}

export function clearCredentials(): void {
  authHeaderValue = null;
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignored, storage unavailable.
  }
}

export function hasCredentials(): boolean {
  return authHeaderValue !== null;
}

export function getUsername(): string | null {
  if (authHeaderValue === null) {
    return null;
  }
  try {
    const decoded = window.atob(authHeaderValue.slice('Basic '.length));
    const separator = decoded.indexOf(':');
    return separator === -1 ? null : decoded.slice(0, separator);
  } catch {
    return null;
  }
}

export function isUnauthorizedError(error: unknown): boolean {
  return error instanceof AxiosError && error.response?.status === 401;
}

export async function getDoctors(): Promise<Doctor[]> {
  const response = await api.get<Doctor[]>('/doctors');
  return response.data;
}

export async function getAvailabilities(doctorId: number): Promise<Availability[]> {
  const response = await api.get<Availability[]>(`/doctors/${doctorId}/availabilities`);
  return response.data;
}

export async function createReservation(payload: ReservationPayload): Promise<Reservation> {
  const response = await api.post<Reservation>('/reservations', payload);
  return response.data;
}

export async function getReports(
  timeframe: ReportTimeframe,
  doctorId?: number,
  fromDate?: string
): Promise<SummaryReportRow[]> {
  const params: Record<string, string> = { timeframe };
  if (doctorId !== undefined) {
    params.doctorId = String(doctorId);
  }
  if (fromDate !== undefined) {
    params.fromDate = fromDate;
  }
  const response = await api.get<SummaryReportRow[]>('/reports', { params });
  return response.data;
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof AxiosError) {
    const serverMessage = (error.response?.data as { message?: string } | undefined)?.message;
    if (serverMessage) {
      return serverMessage;
    }
    switch (error.response?.status) {
      case 401:
        return 'Your sign-in details were rejected. Please check your username and password.';
      case 403:
        return 'Your account is not permitted to perform this action.';
      case 404:
        return 'The requested resource was not found on the clinic server.';
      case 409:
        return 'That appointment slot has just been taken. Please choose another time.';
      case undefined:
        return 'Could not reach the clinic server. Is the Spring Boot backend running on port 8080?';
      default:
        return `The clinic server responded with an unexpected error (HTTP ${error.response?.status}).`;
    }
  }
  return 'An unexpected error occurred.';
}
