import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import colors from '../lib/colors.json';
import { dateLabel, dateRange, fromDateKey, shiftDate } from '../lib/dates';

export function CalendarStrip({ selected, today, onSelect }: { selected: string; today: string; onSelect: (date: string) => void }) {
  const [week, setWeek] = useState(0);
  const [width, setWidth] = useState(0);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const weekEnd = shiftDate(today, week * 7);
  const earlier = week - 1;
  const later = Math.min(0, week + 1);

  function show(next: number) {
    setWeek(next);
    scroll.current?.scrollTo({ x: width, animated: false });
  }

  return <View className="gap-2">
    <View className="flex-row items-center justify-between">
      <Pressable accessibilityRole="button" accessibilityLabel="Previous week" className="p-2" onPress={() => show(earlier)}>
        <ChevronLeft color={colors.textSecondary} size={22} />
      </Pressable>
      <Text className="font-semibold text-textPrimary">{dateLabel(shiftDate(weekEnd, -6))} – {dateLabel(weekEnd)}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Next week" disabled={week === 0} className="p-2" onPress={() => show(later)}>
        <ChevronRight color={week === 0 ? colors.border : colors.textSecondary} size={22} />
      </Pressable>
    </View>
    <View onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
      {width > 0 && <ScrollView key={width} ref={scroll} horizontal pagingEnabled showsHorizontalScrollIndicator={false}
        contentOffset={{ x: width, y: 0 }} onContentSizeChange={() => scroll.current?.scrollTo({ x: width, animated: false })}
        onMomentumScrollEnd={({ nativeEvent }) => {
          const page = Math.round(nativeEvent.contentOffset.x / width);
          if (page === 0) show(earlier);
          if (page === 2) show(later);
        }}>
        {[earlier, week, later].map((offset, index) => (
          <View key={index} style={{ width }} className="flex-row justify-between">
            {dateRange(shiftDate(today, offset * 7 - 6), 7).map((key) => {
              const date = fromDateKey(key);
              const active = selected === key;
              return <Pressable accessibilityRole="button" accessibilityLabel={date.toDateString()}
                accessibilityState={{ selected: active }} key={key} onPress={() => onSelect(key)}
                className={active ? 'flex-1 items-center gap-1 rounded-xl bg-primary py-2' : 'flex-1 items-center gap-1 rounded-xl py-2'}>
                <Text className={active ? 'text-xs text-background' : 'text-xs text-textSecondary'}>
                  {date.toLocaleDateString(undefined, { weekday: 'short' })}
                </Text>
                <Text className={active ? 'font-bold text-background' : 'font-bold text-textPrimary'}>{date.getDate()}</Text>
              </Pressable>;
            })}
          </View>
        ))}
      </ScrollView>}
    </View>
  </View>;
}
