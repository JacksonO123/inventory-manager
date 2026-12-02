'use client';

import { Check, ChevronDown } from 'lucide-react';
import { useLocaleSelector } from 'gt-next';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from './ui/dropdown-menu';
import { Button } from './ui/button';
import { cn } from 'cn';

export function LocaleDropdown() {
  const { locale, locales, setLocale, getLocaleProperties } = useLocaleSelector();
  const current = getLocaleProperties(locale);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="outline" size="sm" className="h-8 gap-2 rounded-full px-3">
            <span className="text-base leading-none">{current.emoji}</span>
            <span className="max-w-24 truncate">{current.nativeName}</span>
            <ChevronDown className="size-3.5 text-muted-foreground" />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Language</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {locales.map((code) => {
            const props = getLocaleProperties(code);
            const active = code === locale;
            return (
              <DropdownMenuItem
                key={code}
                onClick={() => setLocale(code)}
                className={cn('justify-between', active && 'font-medium')}
              >
                <span className="flex items-center gap-2">
                  <span className="text-base leading-none">{props.emoji}</span>
                  <span>{props.nativeName}</span>
                </span>
                {active && <Check className="size-4" />}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
