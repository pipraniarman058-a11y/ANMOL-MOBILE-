import React from 'react';
import { WebView } from 'react-native-webview';

interface Props {
  html: string;
  onMessage: (data: string) => void;
}

export function RazorpayWebView({ html, onMessage }: Props) {
  return (
    <WebView
      source={{ html }}
      onMessage={(e) => onMessage(e.nativeEvent.data)}
      javaScriptEnabled
    />
  );
}
