import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import App from '../App';

describe('Calva App integration', () => {
  it('renders calendar views, switches to contacts, and opens settings', () => {
    render(<App />);

    expect(screen.getByText('Calva')).toBeInTheDocument();
    expect(screen.getByText('Personal')).toBeInTheDocument();
    expect(screen.getAllByText('Engineering Standup')).toHaveLength(3);

    // Switch to Month view
    fireEvent.click(screen.getByRole('button', { name: 'month' }));
    expect(screen.getByText('Mon')).toBeInTheDocument();

    // Switch to Agenda view
    fireEvent.click(screen.getByRole('button', { name: 'agenda' }));
    expect(screen.getAllByText('Upcoming Agenda').length).toBeGreaterThanOrEqual(1);

    // Switch to Contacts
    fireEvent.click(screen.getByRole('button', { name: /Contacts/i }));
    expect(screen.getAllByText('Elena Rostova').length).toBeGreaterThanOrEqual(1);

    // Filter contacts
    const searchInput = screen.getByPlaceholderText(/Search name, email/i);
    fireEvent.change(searchInput, { target: { value: 'Marcus' } });
    expect(screen.getAllByText('Marcus Vance').length).toBeGreaterThanOrEqual(1);

    // Open Settings modal
    fireEvent.click(screen.getByTitle('Settings & Sync'));
    expect(screen.getByText('Settings & Sync')).toBeInTheDocument();
    expect(screen.getByText('CalDAV / CardDAV')).toBeInTheDocument();
  });
});
