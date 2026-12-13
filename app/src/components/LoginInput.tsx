// Email or phone input for sign-in, sign-up and password reset.
// Shows a choice only when this build offers both methods (EXPO_PUBLIC_AUTH_METHODS).
import React, { useState } from 'react';
import { View } from 'react-native';
import { loginMethods, normalizeEmail, type LoginMethod } from '../lib/login';
import { COUNTRIES, normalizePhone } from '../lib/phone';
import { Chip, Field, PhoneField } from './ui';

export function useLoginInput() {
  const methods = loginMethods();
  const [method, setMethod] = useState<LoginMethod>(methods[0]);
  const [email, setEmail] = useState('');
  const [country, setCountry] = useState(COUNTRIES[0]);
  const [phone, setPhone] = useState('');
  const login = method === 'email' ? normalizeEmail(email) : normalizePhone(phone, country);
  return {
    methods, method, setMethod, email, setEmail, country, setCountry, phone, setPhone,
    /** Normalised identifier, or null if what was typed is not valid yet. */
    login,
    invalidText: method === 'email' ? 'البريد الإلكتروني غير صحيح.' : 'رقم الهاتف غير صحيح.',
  };
}

export type LoginInputState = ReturnType<typeof useLoginInput>;

export function LoginInput({ state, onSubmitEditing }: { state: LoginInputState; onSubmitEditing?: () => void }) {
  const s = state;
  return (
    <>
      {s.methods.length > 1 ? (
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 8 }}>
          <Chip label="البريد الإلكتروني" selected={s.method === 'email'} onPress={() => s.setMethod('email')} />
          <Chip label="رقم الهاتف" selected={s.method === 'phone'} onPress={() => s.setMethod('phone')} />
        </View>
      ) : null}
      {s.method === 'email' ? (
        <Field label="البريد الإلكتروني" value={s.email} onChangeText={s.setEmail} keyboardType="email-address"
          autoCapitalize="none" autoCorrect={false} textContentType="emailAddress" autoComplete="email" maxLength={254} textAlign="left"
          onSubmitEditing={onSubmitEditing} />
      ) : (
        <PhoneField value={s.phone} onChangeText={s.setPhone} country={s.country} onCountry={s.setCountry} />
      )}
    </>
  );
}
