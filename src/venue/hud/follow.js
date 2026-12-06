export function createFollowToggle(document, onChange) {
  const label = document.createElement('label');
  label.className = 'venue-follow';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.onchange = () => onChange(input.checked);
  label.append(input, document.createElement('span'));
  return label;
}
