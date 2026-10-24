import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Box } from '@ag.ds-next/react/box';
import { Button } from '@ag.ds-next/react/button';
import { FormStack } from '@ag.ds-next/react/form-stack';
import { Heading } from '@ag.ds-next/react/heading';
import { PageAlert } from '@ag.ds-next/react/page-alert';
import { Select } from '@ag.ds-next/react/select';
import { Stack } from '@ag.ds-next/react/stack';
import { Text } from '@ag.ds-next/react/text';
import { TextInput } from '@ag.ds-next/react/text-input';
import { Textarea } from '@ag.ds-next/react/textarea';
import { createReservation, getAvailabilities, getErrorMessage } from '../api';
import type { Availability, DayOfWeek, Doctor } from '../types';

const SLOT_MINUTES = 30;

const DAY_NAMES: DayOfWeek[] = [
  'SUNDAY',
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
];

function toMinutes(time: string): number {
  const parts = time.split(':');
  return Number(parts[0]) * 60 + Number(parts[1]);
}

function toTimeString(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function todayIsoDate(): string {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function dayOfWeekFromIsoDate(isoDate: string): DayOfWeek | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    return null;
  }
  const parsed = new Date(`${isoDate}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? null : DAY_NAMES[parsed.getDay()];
}

interface SlotOption {
  label: string;
  value: string;
}

function computeSlotHint(
  loadingSlots: boolean,
  doctorId: string,
  dayOfWeek: DayOfWeek | null,
  slotCount: number,
  reservationDate: string
): string {
  if (loadingSlots) {
    return 'Loading clinician sessions...';
  }
  if (doctorId === '') {
    return 'Select a clinician first.';
  }
  if (dayOfWeek === null) {
    return 'Enter a valid reservation date.';
  }
  if (slotCount === 0) {
    return `${reservationDate} is a ${dayOfWeek.toLowerCase()} with no standard sessions.`;
  }
  return `30-minute slots within ${dayOfWeek} sessions on ${reservationDate}.`;
}

export interface BookViewProps {
  doctors: Doctor[];
}

export default function BookView({ doctors }: Readonly<BookViewProps>) {
  const today = useMemo(() => todayIsoDate(), []);
  const [doctorId, setDoctorId] = useState('');
  const [reservationDate, setReservationDate] = useState(today);
  const [availabilities, setAvailabilities] = useState<Availability[]>([]);
  const [startTime, setStartTime] = useState('');
  const [details, setDetails] = useState('');
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<string[]>([]);
  const [apiError, setApiError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);

  useEffect(() => {
    if (doctorId === '') {
      setAvailabilities([]);
      return;
    }
    let cancelled = false;
    setLoadingSlots(true);
    getAvailabilities(Number(doctorId))
      .then((rows) => {
        if (!cancelled) {
          setAvailabilities(rows);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setApiError(getErrorMessage(err));
          setAvailabilities([]);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingSlots(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [doctorId]);

  const dayOfWeek = dayOfWeekFromIsoDate(reservationDate);

  const slots = useMemo<SlotOption[]>(() => {
    if (dayOfWeek === null) {
      return [];
    }
    const result: SlotOption[] = [];
    availabilities
      .filter((availability) => availability.dayOfWeek === dayOfWeek)
      .forEach((availability) => {
        const open = toMinutes(availability.startTime);
        const close = toMinutes(availability.endTime);
        for (let cursor = open; cursor + SLOT_MINUTES <= close; cursor += SLOT_MINUTES) {
          const start = toTimeString(cursor);
          const end = toTimeString(cursor + SLOT_MINUTES);
          result.push({ value: start, label: `${start} - ${end}` });
        }
      });
    return result;
  }, [availabilities, dayOfWeek]);

  useEffect(() => {
    if (startTime !== '' && !slots.some((slot) => slot.value === startTime)) {
      setStartTime('');
    }
  }, [slots, startTime]);

  const selectedDoctor = doctors.find((doctor) => String(doctor.id) === doctorId) ?? null;

  function handleSubmit(event: FormEvent<HTMLElement>) {
    event.preventDefault();
    const errors: string[] = [];
    if (doctorId === '') {
      errors.push('Select a clinician.');
    }
    if (dayOfWeek === null) {
      errors.push('Enter a valid reservation date (YYYY-MM-DD).');
    } else if (reservationDate < today) {
      errors.push('The reservation date cannot be in the past.');
    }
    if (startTime === '') {
      errors.push('Select a start time.');
    }
    if (details.trim().length < 5) {
      errors.push('Describe the reason for your consultation (5 characters or more).');
    }
    setFieldErrors(errors);
    setApiError(null);
    setConfirmation(null);
    if (errors.length > 0 || selectedDoctor === null) {
      return;
    }
    setSubmitting(true);
    createReservation({
      doctorId: selectedDoctor.id,
      reservationDate,
      startTime,
      endTime: toTimeString(toMinutes(startTime) + SLOT_MINUTES),
      consultationDetails: details.trim(),
    })
      .then((reservation) => {
        setConfirmation(
          `${reservation.startTime.slice(0, 5)} - ${reservation.endTime.slice(0, 5)} on ` +
            `${reservation.reservationDate} with ${reservation.doctorName} has been reserved.`
        );
        setDetails('');
      })
      .catch((err: unknown) => {
        setApiError(getErrorMessage(err));
      })
      .finally(() => {
        setSubmitting(false);
      });
  }

  const slotHint = computeSlotHint(
    loadingSlots,
    doctorId,
    dayOfWeek,
    slots.length,
    reservationDate
  );

  return (
    <Stack gap={4}>
      <Heading as="h1">Book an appointment</Heading>
      <Text as="p">
        Choose a clinician, a date and one of their 30-minute consultation slots, then describe
        the reason for your visit.
      </Text>
      {confirmation !== null && (
        <PageAlert
          tone="success"
          title="Reservation confirmed"
          onClose={() => setConfirmation(null)}
        >
          <Text as="p">{confirmation}</Text>
        </PageAlert>
      )}
      {apiError !== null && (
        <PageAlert tone="error" title="Reservation failed" onClose={() => setApiError(null)}>
          <Text as="p">{apiError}</Text>
        </PageAlert>
      )}
      {fieldErrors.length > 0 && (
        <PageAlert tone="warning" title="Please correct the following">
          {fieldErrors.map((message) => (
            <Text as="p" key={message}>
              {message}
            </Text>
          ))}
        </PageAlert>
      )}
      <Box as="form" onSubmit={handleSubmit}>
        <FormStack>
          <Select
            label="Clinician"
            placeholder="Select a clinician"
            value={doctorId}
            onChange={(event) => setDoctorId(event.target.value)}
            required
            maxWidth="lg"
            options={doctors.map((doctor) => ({
              value: String(doctor.id),
              label: `${doctor.name} - ${doctor.specialisation}`,
            }))}
          />
          <TextInput
            label="Reservation date"
            type="date"
            value={reservationDate}
            onChange={(event) => setReservationDate(event.target.value)}
            hint={`Monday to Friday only. Today is ${today}.`}
            required
            maxWidth="md"
          />
          <Select
            label="Start time"
            placeholder="Select a start time"
            value={startTime}
            onChange={(event) => setStartTime(event.target.value)}
            options={slots}
            required
            maxWidth="sm"
            disabled={loadingSlots || doctorId === '' || slots.length === 0}
            hint={slotHint}
          />
          <Textarea
            label="Consultation details"
            value={details}
            onChange={(event) => setDetails(event.target.value)}
            hint="What would you like to discuss with the clinician?"
            rows={4}
            required
            maxWidth="lg"
          />
        </FormStack>
        <Box paddingTop={3}>
          <Button
            type="submit"
            variant="primary"
            loading={submitting}
            loadingLabel="Reserving appointment"
          >
            Reserve appointment
          </Button>
        </Box>
      </Box>
    </Stack>
  );
}
