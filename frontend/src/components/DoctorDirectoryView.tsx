import { useEffect, useMemo, useState } from 'react';
import { Heading } from '@ag.ds-next/react/heading';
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
import type { Doctor } from '../types';

export interface DoctorDirectoryViewProps {
  doctors: Doctor[];
}

export default function DoctorDirectoryView({ doctors }: Readonly<DoctorDirectoryViewProps>) {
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
  // no longer exists, so the table never gets stuck on a stale selection.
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

  return (
    <Stack gap={4}>
      <Heading as="h1">Doctor directory</Heading>
      <Text as="p">Clinicians currently accepting reservations at the clinic.</Text>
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
              </TableRow>
            ))}
            {filteredDoctors.length === 0 && (
              <TableRow>
                <TableCell colSpan={3}>
                  No clinicians match the current header filters.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableWrapper>
    </Stack>
  );
}
