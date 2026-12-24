import { RiArrowDownSLine, RiUser3Line } from '@remixicon/react'
import { Fragment, useRef } from 'react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

interface Props<T extends string> {
  /** The signed-in person. Left out, the menu is Appearance only and is named for it. */
  name?: string
  /** Offer "Sign out", which posts to /auth/logout. */
  signOut?: boolean
  theme: T
  /** The themes to choose from, in groups that a line separates. */
  themes: { value: T; name: string }[][]
  onTheme: (theme: T) => void
}

/** The top bar's one menu for the person: who they are, the appearance, and Sign out. */
export function AccountMenu<T extends string>({ name, signOut, theme, themes, onTheme }: Props<T>) {
  // Outside the menu, whose content is gone once it closes.
  const form = useRef<HTMLFormElement>(null)
  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger render={<Button variant="ghost" size="sm" className="gap-0.5 px-1.5" aria-label={name ? `Account, ${name}` : 'Appearance'} />}>
          <RiUser3Line aria-hidden="true" className="size-4" />
          <RiArrowDownSLine aria-hidden="true" className="size-3.5 text-muted-foreground" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-auto min-w-44 max-w-[min(18rem,calc(100vw-1rem))]">
          {name && (
            <>
              <DropdownMenuGroup>
                <DropdownMenuLabel className="truncate" title={name}>{name}</DropdownMenuLabel>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
            </>
          )}
          <DropdownMenuGroup>
            <DropdownMenuLabel>Appearance</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={theme} onValueChange={(v: T) => onTheme(v)}>
              {themes.map((group, i) => (
                <Fragment key={i}>
                  {i > 0 && <DropdownMenuSeparator />}
                  {group.map((t) => <DropdownMenuRadioItem key={t.value} value={t.value} closeOnClick>{t.name}</DropdownMenuRadioItem>)}
                </Fragment>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuGroup>
          {signOut && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => form.current?.requestSubmit()}>Sign out</DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {/* nginx answers /auth/logout and ends the Offdesk sign-in. */}
      {signOut && <form ref={form} hidden method="post" action="/auth/logout" />}
    </>
  )
}
