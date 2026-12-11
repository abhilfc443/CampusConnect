import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { Logo } from '../components/Logo';
import { EmptyState } from '../components/ui/primitives';

describe('Frontend Component Unit Tests', () => {
  it('renders CampusConnect Logo wordmark', () => {
    render(<Logo />);
    expect(screen.getAllByText(/Campus/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Connect/i)).toBeInTheDocument();
    expect(screen.getByText(/Campus OS/i)).toBeInTheDocument();
  });

  it('renders EmptyState title and description', () => {
    render(<EmptyState icon={<span />} title="No items" description="Nothing to show here." />);
    expect(screen.getByText('No items')).toBeInTheDocument();
    expect(screen.getByText('Nothing to show here.')).toBeInTheDocument();
  });
});
