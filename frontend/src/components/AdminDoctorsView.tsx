import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Box } from '@ag.ds-next/react/box';
import { Button } from '@ag.ds-next/react/button';
import { FormStack } from '@ag.ds-next/react/form-stack';
import { Heading } from '@ag.ds-next/react/heading';
import { PageAlert } from '@ag.ds-next/react/page-alert';
import { Select } from '@ag.ds-next/react/select';
import { Stack } from '@ag.ds-next/react/stack';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableWrapper,
} from '@ag.ds-next/react/table';
import { Text } from '@ag.ds-next/react/text';
import { TextInput } from '@ag.ds-next/react/text-input';
import { createDoctor, deleteDoctor, getErrorMessage, updateDoctor } from '../api';
import type { Doctor, DoctorPayload } from '../types';

export interface AdminDoctorsViewProps {
  doctors: Doctor[];
  onChanged: () => void;
}

const EMPTY_FORM: DoctorPayload = { name: '', specialisation: '', registrationNumber: '' };

export default function AdminDoctorsView({ doctors, onChanged }: Readonly<AdminDoctorsViewProps>) {
  const [editingDoctorId, setEditingDoctorId] = useState<number | null>(null);
  const [form, setForm] = useState<DoctorPayload>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  /** Single-value header filters on the registered clinicians table. */
  const [clinicianFilter, setClinicianFilter] = useState('');
  const [specialisationFilter, setSpecialisationFilter] = useState('');

  const specialisationOptions = useMemo(
    () =>
      [...new Set(doctors.map((doctor) => doctor.specialisation))]
        .sort((a, b) => a.localeCompare(b))
        .map((specialisation) => ({ value: specialisation, label: specialisation })),
    [doctors]
  );

  const filteredDoctors = useMemo(
    () =>
      doctors.filter((doctor) => {
        if (clinicianFilter !== '' && String(doctor.id) !== clinicianFilter) {
          return false;
        }
        if (
          specialisationFilter !== '' &&
          doctor.specialisation !== specialisationFilter
        ) {
          return false;
        }
        return true;
      }),
    [doctors, clinicianFilter, specialisationFilter]
  );

  // Reset a header filter if the clinician or specialisation it points at
  // no longer exists (e.g. after a removal), so the table never gets stuck
  // showing zero rows for a stale selection.
  useEffect(() => {
    if (
      clinicianFilter !== '' &&
      !doctors.some((doctor) => String(doctor.id) === clinicianFilter)
    ) {
      setClinicianFilter('');
    }
    if (
      specialisationFilter !== '' &&
      !doctors.some((doctor) => doctor.specialisation === specialisationFilter)
    ) {
      setSpecialisationFilter('');
    }
  }, [doctors, clinicianFilter, specialisationFilter]);

  function startEdit(doctor: Doctor) {
    setEditingDoctorId(doctor.id);
    setForm({
      name: doctor.name,
      specialisation: doctor.specialisation,
      registrationNumber: doctor.registrationNumber,
    });
    setError(null);
    setSuccess(null);
  }

  function cancelEdit() {
    setEditingDoctorId(null);
    setForm(EMPTY_FORM);
    setError(null);
  }

  function validateForm(): string | null {
    if (form.name.trim().length === 0) return 'Enter a clinician name.';
    if (form.specialisation.trim().length === 0) return 'Enter a specialisation.';
    if (form.registrationNumber.trim().length === 0) return 'Enter a registration number.';
    return null;
  }

  function handleSubmit(event: FormEvent<HTMLElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    const validationError = validateForm();
    if (validationError !== null) {
      setError(validationError);
      return;
    }
    const payload: DoctorPayload = {
      name: form.name.trim(),
      specialisation: form.specialisation.trim(),
      registrationNumber: form.registrationNumber.trim(),
    };
    setSubmitting(true);
    const action =
      editingDoctorId === null
        ? createDoctor(payload).then(() => `Clinician "${payload.name}" added.`)
        : updateDoctor(editingDoctorId, payload).then(() => `Clinician "${payload.name}" updated.`);
    action
      .then((message) => {
        setSuccess(message);
        setForm(EMPTY_FORM);
        setEditingDoctorId(null);
        onChanged();
      })
      .catch((err: unknown) => {
        setError(getErrorMessage(err));
      })
      .finally(() => {
        setSubmitting(false);
      });
  }

  function handleDelete(doctor: Doctor) {
    setError(null);
    setSuccess(null);
    if (!window.confirm(`Remove ${doctor.name}? This cannot be undone.`)) {
      return;
    }
    setDeletingId(doctor.id);
    deleteDoctor(doctor.id)
      .then(() => {
        setSuccess(`Clinician "${doctor.name}" removed.`);
        onChanged();
      })
      .catch((err: unknown) => {
        setError(getErrorMessage(err));
      })
      .finally(() => {
        setDeletingId(null);
      });
  }

  return (
    <Stack gap={4}>
      <Heading as="h1">Manage clinicians</Heading>
      <Text as="p">
        Add, update or remove clinicians at the clinic. New clinicians are automatically given a
        standard Monday to Friday 09:00 - 17:00 availability window.
      </Text>

      {success !== null && (
        <PageAlert tone="success" title="Done" onClose={() => setSuccess(null)}>
          <Text as="p">{success}</Text>
        </PageAlert>
      )}
      {error !== null && (
        <PageAlert tone="error" title="Error" onClose={() => setError(null)}>
          <Text as="p">{error}</Text>
        </PageAlert>
      )}

      <Box as="form" onSubmit={handleSubmit}>
        <FormStack>
          <TextInput
            label="Clinician name"
            value={form.name}
            onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
            required
            maxWidth="lg"
            autoComplete="off"
          />
          <TextInput
            label="Specialisation"
            value={form.specialisation}
            onChange={(event) => setForm((prev) => ({ ...prev, specialisation: event.target.value }))}
            required
            maxWidth="lg"
            autoComplete="off"
          />
          <TextInput
            label="Registration number"
            value={form.registrationNumber}
            onChange={(event) =>
              setForm((prev) => ({ ...prev, registrationNumber: event.target.value }))
            }
            required
            maxWidth="sm"
            autoComplete="off"
          />
        </FormStack>
        <Box paddingTop={3} display="flex" gap={2}>
          <Button
            type="submit"
            variant="primary"
            loading={submitting}
            loadingLabel={editingDoctorId === null ? 'Adding clinician' : 'Saving changes'}
          >
            {editingDoctorId === null ? 'Add clinician' : 'Save changes'}
          </Button>
          {editingDoctorId !== null && (
            <Button type="button" variant="secondary" onClick={cancelEdit} disabled={submitting}>
              Cancel
            </Button>
          )}
        </Box>
      </Box>

      <TableWrapper>
        <Table striped>
          <TableCaption>
            Registered clinicians (
            {filteredDoctors.length === doctors.length
              ? doctors.length
              : `${filteredDoctors.length} of ${doctors.length}`})
          </TableCaption>
          <TableHead>
            <TableRow>
              <TableHeader scope="col">
                <Select
                  label="Clinician"
                  value={clinicianFilter}
                  onChange={(event) => setClinicianFilter(event.target.value)}
                  hideOptionalLabel
                  maxWidth="md"
                  options={[
                    { value: '', label: 'All' },
                    ...doctors.map((doctor) => ({
                      value: String(doctor.id),
                      label: doctor.name,
                    })),
                  ]}
                />
              </TableHeader>
              <TableHeader scope="col">
                <Select
                  label="Specialisation"
                  value={specialisationFilter}
                  onChange={(event) => setSpecialisationFilter(event.target.value)}
                  hideOptionalLabel
                  maxWidth="md"
                  options={[
                    { value: '', label: 'All' },
                    ...specialisationOptions,
                  ]}
                />
              </TableHeader>
              <TableHeader scope="col">Registration number</TableHeader>
              <TableHeader scope="col">Actions</TableHeader>
            </TableRow>
          </TableHead>
          <TableBody>
            {filteredDoctors.map((doctor) => (
              <TableRow key={doctor.id}>
                <TableCell as="th" scope="row" fontWeight="bold">
                  {doctor.name}
                </TableCell>
                <TableCell>{doctor.specialisation}</TableCell>
                <TableCell>{doctor.registrationNumber}</TableCell>
                <TableCell>
                  <Box display="flex" gap={1}>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => startEdit(doctor)}
                    disabled={submitting || deletingId !== null}
                  >
                    Edit
                  </Button>
                  <Button
                    type="button"
                    variant="tertiary"
                    onClick={() => handleDelete(doctor)}
                    loading={deletingId === doctor.id}
                    loadingLabel="Removing"
                    disabled={submitting}
                  >
                    Remove
                  </Button>
                  </Box>
                </TableCell>
              </TableRow>
            ))}
            {filteredDoctors.length === 0 && (
              <TableRow>
                <TableCell colSpan={4}>
                  No clinicians match the current header filters.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableWrapper>

      <Text fontSize="sm">
        {editingDoctorId === null ? (
          <>Tip: fill in the form above, then add the clinician.</>
        ) : (
          <>Editing clinician #{editingDoctorId} - fill in the form and save changes, or cancel.</>
        )}
      </Text>
    </Stack>
  );
}
