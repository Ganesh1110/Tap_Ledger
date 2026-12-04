import React from 'react';
import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

export default function SparklineChart({
  values = [],
  color = '#EAB308',
  height = 54,
}) {
  const pts = values.length >= 2 ? values : [0, 0];
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = max - min || 1;
  const w = 280;
  const padTop = 6;
  const padBottom = 6;
  const usableH = height - padTop - padBottom;

  const coords = pts.map((v, idx) => {
    const x = (idx / (pts.length - 1)) * w;
    const y = padTop + usableH - ((v - min) / span) * usableH;
    return { x, y };
  });

  const linePath = coords
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${w} ${height} L 0 ${height} Z`;

  return (
    <View style={{ height, width: '100%' }}>
      <Svg width="100%" height={height} viewBox={`0 0 ${w} ${height}`}>
        <Defs>
          <LinearGradient id="sparkFill" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor={color} stopOpacity={0.32} />
            <Stop offset="100%" stopColor={color} stopOpacity={0.02} />
          </LinearGradient>
        </Defs>
        <Path d={areaPath} fill="url(#sparkFill)" />
        <Path d={linePath} stroke={color} strokeWidth={2.2} fill="none" />
      </Svg>
    </View>
  );
}
