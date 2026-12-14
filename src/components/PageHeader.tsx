import { router } from 'expo-router';
import React from 'react';
import { useWindowDimensions, View } from 'react-native';
import { IconBtn, Row, Txt } from './ui';

/** Title row for Life screens. On phones it shows a back button to the Life hub. */
export function PageHeader({ title, sub, right, back = true }: { title: string; sub?: string; right?: React.ReactNode; back?: boolean }) {
  const { width } = useWindowDimensions();
  const showBack = back && width < 900;
  return (
    <Row style={{ justifyContent: 'space-between' }}>
      <Row style={{ flex: 1 }}>
        {showBack ? <IconBtn name="chevron-back" size={18} onPress={() => router.navigate('/life')} label="back" /> : null}
        <View style={{ flex: 1 }}>
          <Txt v="h1" numberOfLines={1}>
            {title}
          </Txt>
          {sub ? <Txt v="sub">{sub}</Txt> : null}
        </View>
      </Row>
      {right}
    </Row>
  );
}
