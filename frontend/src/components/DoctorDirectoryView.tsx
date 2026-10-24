import { Heading } from '@ag.ds-next/react/heading';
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
  return (
    <Stack gap={4}>
      <Heading as="h1">Doctor directory</Heading>
      <Text as="p">Clinicians currently accepting reservations at the clinic.</Text>
      <TableWrapper>
        <Table striped>
          <TableCaption>Registered clinicians ({doctors.length})</TableCaption>
          <TableHead>
            <TableRow>
              <TableHeader scope="col">Clinician</TableHeader>
              <TableHeader scope="col">Specialisation</TableHeader>
              <TableHeader scope="col">Registration number</TableHeader>
            </TableRow>
          </TableHead>
          <TableBody>
            {doctors.map((doctor) => (
              <TableRow key={doctor.id}>
                <TableCell as="th" scope="row" fontWeight="bold">
                  {doctor.name}
                </TableCell>
                <TableCell>{doctor.specialisation}</TableCell>
                <TableCell>{doctor.registrationNumber}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableWrapper>
    </Stack>
  );
}
