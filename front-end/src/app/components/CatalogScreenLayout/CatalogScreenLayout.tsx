import { ForwardRefExoticComponent, ReactElement, ReactNode, RefAttributes } from "react";
import { Stack } from "@mantine/core";
import { IconProps } from "@tabler/icons-react";

import Container from "../Container/Container.tsx";
import EmptyResults from "../EmptyResults/EmptyResults.tsx";
import LoadingView from "../LoadingView/LoadingView.tsx";
import { CatalogPagination, type CatalogPaginationType, EdgeScrollArea } from "./components";


export type { CatalogPaginationType };


export type CatalogEmptyStateType = {
  readonly title: string;
  readonly description: string;
  readonly buttonText: string;
  readonly buttonAction: () => void;
};

export type CatalogFilteredEmptyStateType = {
  readonly title: string;
  readonly description: string;
  readonly clearButtonText: string;
  readonly onClear: () => void;
};

type CatalogScreenLayoutPropsType = {
  readonly header: ReactNode;
  readonly toolbar: ReactNode;
  readonly isLoading: boolean;
  readonly totalCount: number;
  readonly visibleCount: number;
  readonly hasActiveFilters: boolean;
  readonly emptyIcon: ForwardRefExoticComponent<IconProps & RefAttributes<SVGSVGElement>>;
  readonly emptyState?: CatalogEmptyStateType;
  readonly emptyFallback?: ReactElement;
  readonly filteredEmptyState: CatalogFilteredEmptyStateType;
  readonly emptyScopeFallback: ReactElement | undefined;
  readonly pagination?: CatalogPaginationType;
  readonly hasStickyHeader?: boolean;
  readonly children: ReactNode;
};

export default function CatalogScreenLayout({
  header,
  toolbar,
  isLoading,
  totalCount,
  visibleCount,
  hasActiveFilters,
  emptyIcon,
  emptyState,
  emptyFallback,
  filteredEmptyState,
  emptyScopeFallback,
  pagination,
  hasStickyHeader = false,
  children
}: CatalogScreenLayoutPropsType): ReactElement
{
  function renderContent(): ReactElement
  {
    if (isLoading === false && totalCount === 0)
    {
      if (emptyFallback !== undefined)
      {
        return emptyFallback;
      }

      if (emptyState !== undefined)
      {
        return (
          <EmptyResults
            icon={emptyIcon}
            title={emptyState.title}
            description={emptyState.description}
            buttonText={emptyState.buttonText}
            buttonAction={emptyState.buttonAction}
          />
        );
      }
    }

    if (isLoading === false && visibleCount === 0)
    {
      if (hasActiveFilters === true)
      {
        return (
          <EmptyResults
            icon={emptyIcon}
            isSmall={true}
            title={filteredEmptyState.title}
            description={filteredEmptyState.description}
            buttonText={filteredEmptyState.clearButtonText}
            buttonAction={filteredEmptyState.onClear}
          />
        );
      }

      if (emptyScopeFallback !== undefined)
      {
        return emptyScopeFallback;
      }

      return (
        <EmptyResults
          icon={emptyIcon}
          isSmall={true}
          title={filteredEmptyState.title}
          description={filteredEmptyState.description}
        />
      );
    }

    return (
      <LoadingView visible={isLoading}>
        {children}
      </LoadingView>
    );
  }

  const shouldShowPagination = pagination !== undefined
    && isLoading === false
    && visibleCount > 0
    && (pagination.onPageSizeChange !== undefined || pagination.totalCount > pagination.pageSize);

  return (
    <Container>
      <Stack gap="lg" h="100%">
        {header}
        {toolbar}
        <EdgeScrollArea hasTopBleed={hasStickyHeader === false}>
          {renderContent()}
        </EdgeScrollArea>
        {shouldShowPagination === true && pagination !== undefined && (
          <CatalogPagination
            currentPage={pagination.currentPage}
            pageSize={pagination.pageSize}
            pageSizeOptions={pagination.pageSizeOptions}
            totalCount={pagination.totalCount}
            onPageChange={pagination.onPageChange}
            onPageSizeChange={pagination.onPageSizeChange}
          />
        )}
      </Stack>
    </Container>
  );
}
