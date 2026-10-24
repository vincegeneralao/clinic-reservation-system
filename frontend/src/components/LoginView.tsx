import { useState, type FormEvent } from 'react';
import { Box } from '@ag.ds-next/react/box';
import { Button } from '@ag.ds-next/react/button';
import { FormStack } from '@ag.ds-next/react/form-stack';
import { Heading } from '@ag.ds-next/react/heading';
import { PageAlert } from '@ag.ds-next/react/page-alert';
import { Stack } from '@ag.ds-next/react/stack';
import { Text } from '@ag.ds-next/react/text';
import { TextInput } from '@ag.ds-next/react/text-input';
import {
  clearCredentials,
  getDoctors,
  getErrorMessage,
  setCredentials,
} from '../api';
import type { Doctor } from '../types';

export interface LoginViewProps {
  onSuccess: (doctors: Doctor[]) => void;
}

export default function LoginView({ onSuccess }: Readonly<LoginViewProps>) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setCredentials(username.trim(), password);
    try {
      const doctors = await getDoctors();
      onSuccess(doctors);
    } catch (err) {
      clearCredentials();
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Stack gap={5}>
      <Heading as="h1">Sign in</Heading>
      <Text as="p">
        Enter your clinic account credentials to book appointments and view the availability
        report. Demonstration accounts: patient / password, admin / admin123.
      </Text>
      {error !== null && (
        <PageAlert tone="error" title="Sign in failed" onClose={() => setError(null)}>
          <Text as="p">{error}</Text>
        </PageAlert>
      )}
      <Box as="form" onSubmit={handleSubmit}>
        <FormStack>
          <TextInput
            label="Username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            autoComplete="username"
            required
            maxWidth="sm"
          />
          <TextInput
            label="Password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            required
            maxWidth="sm"
          />
        </FormStack>
        <Box paddingTop={3}>
          <Button type="submit" variant="primary" loading={submitting} loadingLabel="Signing in">
            Sign in
          </Button>
        </Box>
      </Box>
    </Stack>
  );
}
