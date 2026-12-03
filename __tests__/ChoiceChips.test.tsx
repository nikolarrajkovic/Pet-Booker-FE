import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';
import { describeBothLayouts, withProviders } from './test-utils';
import { ChoiceChips, MultiChoiceChips } from '../components/shared/ChoiceChips';

/** The shared choice chips: one of them (radio) or any of them (toggle buttons). */

const OPTIONS = [
  { value: 0, label: 'Flat' },
  { value: 1, label: 'House' },
  { value: 2, label: 'Other' },
];

describeBothLayouts('ChoiceChips', ({ renderScreen }) => {
  it('is a radio group whose chips say which one is chosen', () => {
    const onChange = jest.fn();
    renderScreen(
      <ChoiceChips label="Type of home" required options={OPTIONS} value={1} onChange={onChange} />
    );

    expect(screen.getByLabelText('Type of home').props.accessibilityRole).toBe('radiogroup');
    expect(screen.getByRole('radio', { name: 'House' }).props.accessibilityState).toMatchObject({
      checked: true,
    });
    expect(screen.getByRole('radio', { name: 'Flat' }).props.accessibilityState).toMatchObject({
      checked: false,
    });

    fireEvent.press(screen.getByRole('radio', { name: 'Flat' }));
    expect(onChange).toHaveBeenLastCalledWith(0);
  });

  it('keeps a choice when pressed again, unless it may be cleared', () => {
    const onChange = jest.fn();
    const { rerender } = renderScreen(
      <ChoiceChips options={OPTIONS} value={1} onChange={onChange} />
    );
    fireEvent.press(screen.getByRole('radio', { name: 'House' }));
    expect(onChange).toHaveBeenLastCalledWith(1);

    rerender(
      withProviders(<ChoiceChips options={OPTIONS} value={1} onChange={onChange} allowClear />)
    );
    fireEvent.press(screen.getByRole('radio', { name: 'House' }));
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it('shows an error in place of the hint', () => {
    renderScreen(
      <ChoiceChips
        options={OPTIONS}
        value={null}
        onChange={jest.fn()}
        hint="Where the animal would live"
        error="Choose your type of home."
      />
    );
    expect(screen.getByText('Choose your type of home.')).toBeTruthy();
    expect(screen.queryByText('Where the animal would live')).toBeNull();
  });

  it('ignores presses while disabled', () => {
    const onChange = jest.fn();
    renderScreen(<ChoiceChips options={OPTIONS} value={null} onChange={onChange} disabled />);
    fireEvent.press(screen.getByRole('radio', { name: 'Other' }));
    expect(onChange).not.toHaveBeenCalled();
  });
});

describeBothLayouts('MultiChoiceChips', ({ renderScreen }) => {
  it('toggles each chip in and out of the choice', () => {
    const onChange = jest.fn();
    const { rerender } = renderScreen(
      <MultiChoiceChips options={OPTIONS} value={[2]} onChange={onChange} />
    );

    expect(screen.getByRole('button', { name: 'Other' }).props.accessibilityState).toMatchObject({
      selected: true,
    });
    fireEvent.press(screen.getByRole('button', { name: 'Flat' }));
    expect(onChange).toHaveBeenLastCalledWith([2, 0]);

    rerender(
      withProviders(<MultiChoiceChips options={OPTIONS} value={[2, 0]} onChange={onChange} />)
    );
    fireEvent.press(screen.getByRole('button', { name: 'Other' }));
    expect(onChange).toHaveBeenLastCalledWith([0]);
  });
});
