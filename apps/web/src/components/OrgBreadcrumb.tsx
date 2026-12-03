'use client';

import Link from 'next/link';
import { T } from 'gt-next';
import { Org } from '../types/types';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator
} from './ui/breadcrumb';

type OrgBreadcrumbProps = {
  org: Org;
  itemName?: string;
};

export function OrgBreadcrumb({ org, itemName }: OrgBreadcrumbProps) {
  return (
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink render={<Link href="/orgs" />}>
            <T>Orgs</T>
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbLink render={<Link href={`/orgs/${org.path}`} />}>{org.name}</BreadcrumbLink>
        </BreadcrumbItem>
        {itemName !== undefined && (
          <>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>{itemName}</BreadcrumbPage>
            </BreadcrumbItem>
          </>
        )}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
