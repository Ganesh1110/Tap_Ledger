import React from 'react';
import { StyleSheet, Text as RNText } from 'react-native';
import { font } from './theme';

const WEIGHT_TO_FONT = {
  '400': font.regular,
  normal: font.regular,
  '500': font.medium,
  '600': font.semibold,
  '700': font.bold,
  bold: font.bold,
  '800': font.extrabold,
  '900': font.extrabold,
};

export function AppText({ style, ...props }) {
  const flat = StyleSheet.flatten(style) || {};
  const mappedFont = flat.fontFamily || WEIGHT_TO_FONT[String(flat.fontWeight || '400')] || font.regular;

  return (
    <RNText
      {...props}
      style={[
        style,
        {
          fontFamily: mappedFont,
          fontWeight: undefined,
        },
      ]}
    />
  );
}

export default AppText;
