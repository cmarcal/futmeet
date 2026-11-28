import { Navigate } from 'react-router-dom';
import { Layout } from '../Layout';
import { Alert } from '../Alert';
import { LoadingSpinner } from '../LoadingSpinner';
import { getApiErrorMessage, isNotFoundError } from '../../utils/apiErrors';

export interface PageStateProps {
  isLoading: boolean;
  error: Error | null;
}

export const PageState = ({ isLoading, error }: PageStateProps) => {
  if (error && isNotFoundError(error)) {
    return <Navigate to="/" replace />;
  }

  if (error) {
    return (
      <Layout>
        <Alert variant="error">{getApiErrorMessage(error)}</Alert>
      </Layout>
    );
  }

  if (isLoading) {
    return (
      <Layout>
        <LoadingSpinner />
      </Layout>
    );
  }

  return null;
};
