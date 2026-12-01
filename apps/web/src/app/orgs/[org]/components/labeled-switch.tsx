import { useId } from 'react';
import { Label } from '../../../../components/ui/label';
import { Switch } from '../../../../components/ui/switch';
type LabeledSwitchProps = {
  label: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
};

export function LabeledSwitch({ label, checked, onCheckedChange }: LabeledSwitchProps) {
  const switchId = useId();

  return (
    <div className="flex items-center gap-2">
      <Switch id={switchId} checked={checked} onCheckedChange={onCheckedChange} />
      <Label htmlFor={switchId}>{label}</Label>
    </div>
  );
}
