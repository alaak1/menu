import { Button, IconButton, Row, T } from '../../components/ui';
import { addDays, weekLabel, weekStart } from '../../utils/dates';
export function WeekPicker({ week, onChange }: { week: string; onChange: (v: string) => void }) {
  return (
    <>
      <Row style={{ justifyContent: 'space-between' }}>
        <IconButton
          name="chevron-back"
          label="Previous week"
          onPress={() => onChange(addDays(week, -7))}
        />
        <T kind="label" style={{ textAlign: 'center', flex: 1 }}>
          {weekLabel(week)}
        </T>
        <IconButton
          name="chevron-forward"
          label="Next week"
          onPress={() => onChange(addDays(week, 7))}
        />
      </Row>
      {week !== weekStart() ? (
        <Button label="Back to this week" variant="ghost" onPress={() => onChange(weekStart())} />
      ) : null}
    </>
  );
}
